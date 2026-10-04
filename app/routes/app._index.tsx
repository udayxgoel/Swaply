import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import crypto from "node:crypto";
import { Form, Link, useActionData, useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import db from "../db.server";
import { ensureShop } from "../models/shop.server";
import { authenticate } from "../shopify.server";
import { hashPublicToken } from "../services/security/token.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session.shop);

  const [total, pending, completed, retained] = await Promise.all([
    db.exchange.count({ where: { shopId: shop.id } }),
    db.exchange.count({
      where: {
        shopId: shop.id,
        status: {
          in: ["REQUESTED", "INVENTORY_RESERVED", "APPROVED", "RETURN_PENDING"],
        },
      },
    }),
    db.exchange.count({ where: { shopId: shop.id, status: "COMPLETED" } }),
    db.exchangeItem.aggregate({
      where: { exchange: { shopId: shop.id } },
      _sum: { priceDifferenceCents: true },
    }),
  ]);

  const recent = await db.exchange.findMany({
    where: { shopId: shop.id },
    orderBy: { createdAt: "desc" },
    take: 5,
    include: { customer: true, items: true, accessLinks: { take: 1, orderBy: { createdAt: "desc" } } },
  });

  return {
    metrics: {
      total,
      pending,
      completed,
      retainedCents: retained._sum.priceDifferenceCents ?? 0,
    },
    recent,
    appUrl: process.env.SHOPIFY_APP_URL || "",
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await ensureShop(session.shop);
  const formData = await request.formData();
  const intent = formData.get("intent");

  if (intent === "create_demo") {
    // Query merchant's real store product to make demo accurate
    const response = await admin.graphql(`
      #graphql
      query SwaplyDemoProduct {
        products(first: 1) {
          nodes {
            id
            title
            featuredImage { url }
            variants(first: 10) {
              nodes {
                id
                title
                selectedOptions { name value }
                inventoryItem { id }
              }
            }
          }
        }
      }
    `);

    const json = await response.json();
    const product = json?.data?.products?.nodes?.[0];
    const firstVariant = product?.variants?.nodes?.[0];
    const sizeOpt =
      firstVariant?.selectedOptions?.find(
        (o: { name: string; value: string }) => o.name.toLowerCase() === "size",
      )?.value ||
      firstVariant?.title ||
      "M";

    const customer = await db.customer.create({
      data: {
        shopId: shop.id,
        email: "alex.fashion@example.com",
        firstName: "Alex",
        lastName: "Customer",
      },
    });

    const exchange = await db.exchange.create({
      data: {
        shopId: shop.id,
        customerId: customer.id,
        shopifyOrderId: `gid://shopify/Order/demo-${Date.now()}`,
        shopifyOrderName: `#DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
        status: "REQUESTED",
        reason: "NEED_ANOTHER_SIZE",
        items: {
          create: {
            shopifyLineItemId: `gid://shopify/LineItem/demo-${Date.now()}`,
            originalProductId: product?.id || "gid://shopify/Product/demo",
            originalVariantId: firstVariant?.id || "gid://shopify/ProductVariant/demo",
            originalTitle: product?.title || "Classic Oversized T-Shirt",
            originalSize: sizeOpt,
            originalImageUrl: product?.featuredImage?.url || null,
            requestedVariantId: firstVariant?.id || "gid://shopify/ProductVariant/demo",
            requestedSize: sizeOpt,
            quantity: 1,
          },
        },
        events: {
          create: {
            type: "CREATED",
            actorType: "SYSTEM",
            message: "Demo exchange created for testing",
          },
        },
      },
    });

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = hashPublicToken(rawToken);

    await db.customerExchangeLink.create({
      data: {
        exchangeId: exchange.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });

    return { demoCreated: true, rawToken };
  }

  return null;
};

export default function Index() {
  const { metrics, recent } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ demoCreated?: boolean; rawToken?: string }>();
  const navigate = useNavigate();

  return (
    <s-page heading="Swaply Overview">
      <Form method="post" slot="primary-action">
        <input type="hidden" name="intent" value="create_demo" />
        <s-button type="submit">Create Test Exchange Link</s-button>
      </Form>

      {actionData?.demoCreated && actionData.rawToken && (
        <s-section heading="🎉 Test Exchange Created!">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text>
                Click the link below to test the customer size exchange experience:
              </s-text>
              <s-link href={`/exchange/${actionData.rawToken}`} target="_blank">
                Open Customer Exchange Portal (/exchange/{actionData.rawToken})
              </s-link>
            </s-stack>
          </s-box>
        </s-section>
      )}

      <s-section heading="Overview">
        <s-grid
          gridTemplateColumns="repeat(auto-fit, minmax(160px, 1fr))"
          gap="base"
        >
          <Metric label="Exchange requests" value={metrics.total} />
          <Metric label="Needs attention" value={metrics.pending} />
          <Metric label="Completed" value={metrics.completed} />
          <Metric
            label="Revenue retained"
            value={formatCurrency(metrics.retainedCents)}
          />
        </s-grid>
      </s-section>

      <s-section heading="Recent exchanges">
        {recent.length === 0 ? (
          <s-paragraph>
            No exchange requests yet. Click "Create Test Exchange Link" above to generate your first test request!
          </s-paragraph>
        ) : (
          <s-stack direction="block" gap="small">
            {recent.map((exchange) => {
              const item = exchange.items[0];

              return (
                <s-box
                  key={exchange.id}
                  padding="base"
                  borderWidth="base"
                  borderRadius="base"
                >
                  <s-stack
                    direction="inline"
                    justifyContent="space-between"
                    gap="base"
                  >
                    <s-stack direction="block" gap="small">
                      <s-text>
                        {exchange.shopifyOrderName ?? exchange.shopifyOrderId}
                      </s-text>
                      <s-text color="subdued">
                        {item?.originalTitle ?? "Exchange item"}:{" "}
                        {item?.originalSize ??
                          item?.originalVariantTitle ??
                          "Original"}{" "}
                        to {item?.requestedSize}
                      </s-text>
                    </s-stack>
                    <s-stack direction="inline" gap="base" alignItems="center">
                      <s-badge>{exchange.status}</s-badge>
                      <s-link href={`/app/exchanges/${exchange.id}`}>
                        <s-button variant="tertiary">Open</s-button>
                      </s-link>
                    </s-stack>
                  </s-stack>
                </s-box>
              );
            })}
          </s-stack>
        )}
      </s-section>
    </s-page>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-stack direction="block" gap="small">
        <s-text color="subdued">{label}</s-text>
        <s-heading>{value}</s-heading>
      </s-stack>
    </s-box>
  );
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
