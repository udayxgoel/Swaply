import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import crypto from "node:crypto";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import db from "../db.server";
import { ensureShop } from "../models/shop.server";
import { authenticate } from "../shopify.server";
import { hashPublicToken } from "../services/security/token.server";
import { DashboardHeader } from "../components/dashboard/Header";
import { MetricCard } from "../components/dashboard/MetricCard";
import { ExchangeTable } from "../components/dashboard/ExchangeTable";
import { EmptyState } from "../components/dashboard/EmptyState";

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
    include: { customer: true, items: true },
  });

  return {
    shop,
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
  const { shop, metrics, recent } = useLoaderData<typeof loader>();
  const actionData = useActionData<{ demoCreated?: boolean; rawToken?: string }>();

  const formattedRecent = recent.map((ex) => {
    const item = ex.items[0];
    const customerName =
      [ex.customer?.firstName, ex.customer?.lastName]
        .filter(Boolean)
        .join(" ") ||
      ex.customer?.email ||
      "Customer";

    return {
      id: ex.id,
      orderName: ex.shopifyOrderName ?? ex.shopifyOrderId,
      customerName,
      customerEmail: ex.customer?.email,
      itemTitle: item?.originalTitle ?? "Fashion Item",
      originalSize: item?.originalSize ?? item?.originalVariantTitle ?? "Original",
      requestedSize: item?.requestedSize ?? "New Size",
      status: ex.status,
      createdAt: ex.createdAt,
    };
  });

  return (
    <s-page heading="">
      <DashboardHeader
        title={`Overview — ${shop.name || shop.shopDomain}`}
        subtitle="Monitor size exchanges and track retained store revenue."
        actions={
          <Form method="post">
            <input type="hidden" name="intent" value="create_demo" />
            <s-button type="submit" variant="primary">
              Create Test Exchange Link
            </s-button>
          </Form>
        }
      />

      {actionData?.demoCreated && actionData.rawToken && (
        <s-section>
          <div
            style={{
              backgroundColor: "#f4f6f8",
              border: "1px solid #e1e3e5",
              borderRadius: "6px",
              padding: "16px",
              marginBottom: "20px",
            }}
          >
            <div style={{ fontWeight: 600, color: "#202223", fontSize: "14px" }}>
              Test Exchange Created
            </div>
            <p style={{ color: "#6d7175", margin: "4px 0 12px 0", fontSize: "13px" }}>
              Test the customer size exchange portal:
            </p>
            <s-link href={`/exchange/${actionData.rawToken}`} target="_blank">
              Open Customer Exchange Portal (/exchange/{actionData.rawToken})
            </s-link>
          </div>
        </s-section>
      )}

      {/* Summary KPI Grid */}
      <s-section>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: "12px",
            marginBottom: "24px",
          }}
        >
          <MetricCard
            label="Total Requests"
            value={metrics.total}
            subtitle="Lifetime exchange requests"
          />
          <MetricCard
            label="Needs Attention"
            value={metrics.pending}
            subtitle="Requires merchant review"
          />
          <MetricCard
            label="Completed"
            value={metrics.completed}
            subtitle="Fulfilled size exchanges"
          />
          <MetricCard
            label="Revenue Retained"
            value={formatCurrency(metrics.retainedCents)}
            subtitle="Net saved store revenue"
          />
        </div>
      </s-section>

      {/* Recent Exchanges Section */}
      <s-section>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "12px",
          }}
        >
          <h2
            style={{
              fontSize: "16px",
              fontWeight: 600,
              color: "#202223",
              margin: 0,
            }}
          >
            Recent Exchange Requests
          </h2>
          {recent.length > 0 ? (
            <s-link href="/app/exchanges">View all exchanges →</s-link>
          ) : null}
        </div>

        {recent.length === 0 ? (
          <EmptyState
            title="No exchange requests yet"
            description="When customers request a size exchange, their order details and requested size will appear here automatically."
            action={
              <Form method="post">
                <input type="hidden" name="intent" value="create_demo" />
                <s-button type="submit" variant="primary">
                  Create Test Exchange Link
                </s-button>
              </Form>
            }
          />
        ) : (
          <ExchangeTable exchanges={formattedRecent} />
        )}
      </s-section>
    </s-page>
  );
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
