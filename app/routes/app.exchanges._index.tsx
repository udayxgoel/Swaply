import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import db from "../db.server";
import { ensureShop } from "../models/shop.server";
import { authenticate } from "../shopify.server";

const filterStatuses = {
  all: undefined,
  pending: ["REQUESTED", "INVENTORY_RESERVED", "APPROVED", "RETURN_PENDING"],
  approved: ["APPROVED"],
  return_pending: ["RETURN_PENDING"],
  completed: ["COMPLETED"],
  failed: ["OUT_OF_STOCK", "RETURN_REJECTED", "FAILED", "EXPIRED"],
} as const;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session.shop);
  const url = new URL(request.url);
  const filter = url.searchParams.get("status") ?? "all";
  const statuses =
    filterStatuses[filter as keyof typeof filterStatuses] ??
    filterStatuses.all;

  const exchanges = await db.exchange.findMany({
    where: {
      shopId: shop.id,
      ...(statuses ? { status: { in: [...statuses] } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { customer: true, items: true },
  });

  return { exchanges, filter };
};

export default function Exchanges() {
  const { exchanges, filter } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Exchanges">
      <s-section>
        <s-stack direction="inline" gap="small">
          {Object.keys(filterStatuses).map((statusFilter) => (
            <s-link
              key={statusFilter}
              href={`/app/exchanges?status=${statusFilter}`}
            >
              <s-button
                variant={filter === statusFilter ? "primary" : "tertiary"}
              >
                {formatFilter(statusFilter)}
              </s-button>
            </s-link>
          ))}
        </s-stack>
      </s-section>

      <s-section heading="Requests">
        {exchanges.length === 0 ? (
          <s-paragraph>No exchanges match this filter.</s-paragraph>
        ) : (
          <s-stack direction="block" gap="small">
            {exchanges.map((exchange) => {
              const item = exchange.items[0];
              const customerName =
                [exchange.customer?.firstName, exchange.customer?.lastName]
                  .filter(Boolean)
                  .join(" ") ||
                exchange.customer?.email ||
                "Customer";

              return (
                <s-box
                  key={exchange.id}
                  padding="base"
                  borderWidth="base"
                  borderRadius="base"
                >
                  <s-grid
                    gridTemplateColumns="1fr 1fr 1fr 1fr auto"
                    gap="base"
                    alignItems="center"
                  >
                    <s-stack direction="block" gap="small">
                      <s-text>{exchange.shopifyOrderName ?? exchange.id}</s-text>
                      <s-text color="subdued">{customerName}</s-text>
                    </s-stack>
                    <s-text>{item?.originalTitle ?? "Item"}</s-text>
                    <s-text>
                      {item?.originalSize ?? item?.originalVariantTitle ?? "-"} to{" "}
                      {item?.requestedSize ?? "-"}
                    </s-text>
                    <s-badge>{exchange.status}</s-badge>
                    <s-link href={`/app/exchanges/${exchange.id}`}>
                      <s-button>View</s-button>
                    </s-link>
                  </s-grid>
                </s-box>
              );
            })}
          </s-stack>
        )}
      </s-section>
    </s-page>
  );
}

function formatFilter(filter: string) {
  return filter
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
