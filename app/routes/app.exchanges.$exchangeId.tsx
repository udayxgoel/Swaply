import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Form, redirect, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";

import db from "../db.server";
import { transitionExchange } from "../features/exchanges/service.server";
import type { ExchangeStatus } from "../features/exchanges/status";
import { canTransitionExchange } from "../features/exchanges/status";
import { ensureShop } from "../models/shop.server";
import { authenticate } from "../shopify.server";
import { DashboardHeader } from "../components/dashboard/Header";
import { ExchangeStatusBadge } from "../components/dashboard/ExchangeStatusBadge";

const merchantTransitions = [
  { intent: "approve", label: "Approve Exchange", targetStatus: "APPROVED", variant: "primary" },
  { intent: "mark_return_pending", label: "Mark Return Pending", targetStatus: "RETURN_PENDING", variant: "tertiary" },
  { intent: "mark_return_received", label: "Mark Return Received", targetStatus: "RETURN_RECEIVED", variant: "primary" },
  { intent: "mark_replacement_fulfilled", label: "Ship Replacement", targetStatus: "REPLACEMENT_FULFILLED", variant: "primary" },
  { intent: "complete", label: "Complete Exchange", targetStatus: "COMPLETED", variant: "primary" },
  { intent: "cancel", label: "Cancel Exchange", targetStatus: "CANCELLED", variant: "critical" },
] as const;

export const loader = async ({ params, request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session.shop);
  const exchange = await db.exchange.findFirstOrThrow({
    where: { id: params.exchangeId, shopId: shop.id },
    include: {
      customer: true,
      events: { orderBy: { createdAt: "asc" } },
      inventoryReservations: true,
      items: true,
      replacementShipment: true,
      returnShipment: true,
    },
  });

  return { exchange };
};

export const action = async ({ params, request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await ensureShop(session.shop);
  const formData = await request.formData();
  const intent = String(formData.get("intent"));

  const actionConfig = merchantTransitions.find((a) => a.intent === intent);

  if (!params.exchangeId || !actionConfig) {
    throw new Response("Unsupported exchange action", { status: 400 });
  }

  await transitionExchange({
    exchangeId: params.exchangeId,
    shopId: shop.id,
    toStatus: actionConfig.targetStatus as ExchangeStatus,
    actorType: "MERCHANT",
    actorId: session.id,
    message: `Merchant selected ${actionConfig.label}`,
    idempotencyKey: `${intent}:${params.exchangeId}:${Date.now()}`,
  });

  return redirect(`/app/exchanges/${params.exchangeId}`);
};

export default function ExchangeDetail() {
  const { exchange } = useLoaderData<typeof loader>();
  const item = exchange.items[0];

  const currentStatus = exchange.status as ExchangeStatus;
  const validActions = merchantTransitions.filter((act) =>
    canTransitionExchange(currentStatus, act.targetStatus as ExchangeStatus),
  );

  const customerName =
    [exchange.customer?.firstName, exchange.customer?.lastName]
      .filter(Boolean)
      .join(" ") ||
    exchange.customer?.email ||
    "Customer";

  return (
    <s-page heading="">
      <DashboardHeader
        title={`Exchange — ${exchange.shopifyOrderName ?? exchange.id}`}
        subtitle={`Requested on ${new Date(exchange.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`}
        actions={
          <s-link href="/app/exchanges">
            <s-button variant="tertiary">← Back to exchanges</s-button>
          </s-link>
        }
      />

      {/* Overview Status Grid */}
      <s-section>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "1rem",
            marginBottom: "1.5rem",
          }}
        >
          {/* Original Item */}
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              padding: "1.25rem",
              boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
            }}
          >
            <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
              Original Item
            </div>
            <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#0f172a", marginTop: "0.375rem" }}>
              {item?.originalTitle || "Fashion Item"}
            </div>
            <div style={{ fontSize: "0.875rem", color: "#64748b", marginTop: "0.25rem" }}>
              Size: <strong>{item?.originalSize || item?.originalVariantTitle || "Standard"}</strong>
            </div>
          </div>

          {/* Requested Replacement */}
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              padding: "1.25rem",
              boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
            }}
          >
            <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
              Requested Size Replacement
            </div>
            <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#2563eb", marginTop: "0.375rem" }}>
              Size: {item?.requestedSize || "Selected Size"}
            </div>
            <div style={{ fontSize: "0.875rem", color: "#64748b", marginTop: "0.25rem" }}>
              {item?.requestedVariantTitle || "Reserved Variant"}
            </div>
          </div>

          {/* Customer */}
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              padding: "1.25rem",
              boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
            }}
          >
            <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
              Customer Details
            </div>
            <div style={{ fontSize: "1rem", fontWeight: 700, color: "#0f172a", marginTop: "0.375rem" }}>
              {customerName}
            </div>
            {exchange.customer?.email ? (
              <div style={{ fontSize: "0.8125rem", color: "#64748b", marginTop: "0.25rem" }}>
                {exchange.customer.email}
              </div>
            ) : null}
          </div>

          {/* Status */}
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              padding: "1.25rem",
              boxShadow: "0 1px 3px rgba(0,0,0,0.02)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>
              Exchange Status
            </div>
            <div style={{ marginTop: "0.5rem" }}>
              <ExchangeStatusBadge status={exchange.status} />
            </div>
            <div style={{ fontSize: "0.75rem", color: "#94a3b8", marginTop: "0.5rem" }}>
              Reason: {exchange.reason}
            </div>
          </div>
        </div>
      </s-section>

      {/* Action Toolbar */}
      <s-section>
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            padding: "1.25rem",
            marginBottom: "1.5rem",
          }}
        >
          <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "#0f172a", margin: "0 0 0.875rem 0" }}>
            Available Merchant Actions
          </h2>
          {validActions.length === 0 ? (
            <p style={{ fontSize: "0.875rem", color: "#64748b", margin: 0 }}>
              No active actions available for exchange in status <strong>{exchange.status}</strong>.
            </p>
          ) : (
            <Form method="post">
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                {validActions.map((act) => (
                  <button
                    key={act.intent}
                    name="intent"
                    value={act.intent}
                    type="submit"
                    style={{
                      backgroundColor:
                        act.variant === "primary"
                          ? "#2563eb"
                          : act.variant === "critical"
                          ? "#dc2626"
                          : "#f1f5f9",
                      color: act.variant === "tertiary" ? "#0f172a" : "#ffffff",
                      border: "none",
                      borderRadius: "8px",
                      padding: "0.625rem 1.25rem",
                      fontWeight: 600,
                      fontSize: "0.875rem",
                      cursor: "pointer",
                      boxShadow:
                        act.variant === "primary"
                          ? "0 2px 6px rgba(37,99,235,0.2)"
                          : "none",
                    }}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </Form>
          )}
        </div>
      </s-section>

      {/* Timeline Section */}
      <s-section>
        <div
          style={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            padding: "1.5rem",
          }}
        >
          <h2 style={{ fontSize: "1rem", fontWeight: 700, color: "#0f172a", margin: "0 0 1rem 0" }}>
            Audit History & Activity Log
          </h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {exchange.events.map((event, idx) => (
              <div
                key={event.id}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "0.875rem",
                  paddingBottom: idx === exchange.events.length - 1 ? 0 : "0.75rem",
                  borderBottom:
                    idx === exchange.events.length - 1 ? "none" : "1px solid #f1f5f9",
                }}
              >
                <div
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    backgroundColor: "#f1f5f9",
                    color: "#475569",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    marginTop: "2px",
                  }}
                >
                  {idx + 1}
                </div>
                <div>
                  <div style={{ fontSize: "0.875rem", fontWeight: 600, color: "#0f172a" }}>
                    {event.type}
                  </div>
                  <div style={{ fontSize: "0.8125rem", color: "#64748b", marginTop: "2px" }}>
                    {event.fromStatus ? `${event.fromStatus} → ` : ""}
                    {event.toStatus ?? event.message}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#94a3b8", marginTop: "2px" }}>
                    {new Date(event.createdAt).toLocaleString("en-US")} • By {event.actorType}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
