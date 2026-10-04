import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import db from "../db.server";
import { ensureShop } from "../models/shop.server";
import { authenticate } from "../shopify.server";
import { DashboardHeader } from "../components/dashboard/Header";
import { ExchangeTable } from "../components/dashboard/ExchangeTable";
import { EmptyState } from "../components/dashboard/EmptyState";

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

  const formattedExchanges = exchanges.map((ex) => {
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
        title="Exchanges"
        subtitle="Review, approve, and track size exchange requests across your store."
      />

      {/* Filter Tabs */}
      <s-section>
        <div
          style={{
            display: "flex",
            gap: "0.5rem",
            flexWrap: "wrap",
            marginBottom: "1.5rem",
          }}
        >
          {Object.keys(filterStatuses).map((statusFilter) => {
            const isActive = filter === statusFilter;
            return (
              <s-link
                key={statusFilter}
                href={`/app/exchanges?status=${statusFilter}`}
              >
                <s-button variant={isActive ? "primary" : "tertiary"}>
                  {formatFilter(statusFilter)}
                </s-button>
              </s-link>
            );
          })}
        </div>
      </s-section>

      {/* Exchange List Table or Empty State */}
      <s-section>
        {exchanges.length === 0 ? (
          <EmptyState
            title={`No ${filter !== "all" ? filter : ""} exchanges found`}
            description="There are currently no size exchange requests matching this status filter."
          />
        ) : (
          <ExchangeTable exchanges={formattedExchanges} />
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
