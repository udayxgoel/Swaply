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

  return (
    <s-page heading={`Exchange ${exchange.shopifyOrderName ?? exchange.id}`}>
      <s-section>
        <s-link href="/app/exchanges">
          <s-button variant="tertiary">Back to exchanges</s-button>
        </s-link>
      </s-section>

      <s-section heading="Customer">
        <s-stack direction="block" gap="small">
          <s-text>
            {[exchange.customer?.firstName, exchange.customer?.lastName]
              .filter(Boolean)
              .join(" ") || "Customer"}
          </s-text>
          {exchange.customer?.email ? (
            <s-text color="subdued">{exchange.customer.email}</s-text>
          ) : null}
        </s-stack>
      </s-section>

      <s-section heading="Requested exchange">
        <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text color="subdued">Original Item</s-text>
              <s-text>{item?.originalTitle ?? "Item"}</s-text>
              <s-text>{item?.originalSize ?? item?.originalVariantTitle}</s-text>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text color="subdued">Requested Size</s-text>
              <s-text>{item?.requestedSize}</s-text>
              <s-text>{item?.requestedVariantTitle}</s-text>
            </s-stack>
          </s-box>
          <s-box padding="base" borderWidth="base" borderRadius="base">
            <s-stack direction="block" gap="small">
              <s-text color="subdued">Current Status</s-text>
              <s-badge>{exchange.status}</s-badge>
              <s-text>{exchange.reason}</s-text>
            </s-stack>
          </s-box>
        </s-grid>
      </s-section>

      <s-section heading="Actions">
        {validActions.length === 0 ? (
          <s-paragraph>
            No active actions available for exchange in status <strong>{exchange.status}</strong>.
          </s-paragraph>
        ) : (
          <Form method="post">
            <s-stack direction="inline" gap="small">
              {validActions.map((act) => (
                <button
                  key={act.intent}
                  name="intent"
                  value={act.intent}
                  type="submit"
                  style={{
                    backgroundColor: act.variant === "primary" ? "#2563eb" : act.variant === "critical" ? "#dc2626" : "#f1f5f9",
                    color: act.variant === "tertiary" ? "#0f172a" : "#ffffff",
                    border: "none",
                    borderRadius: "8px",
                    padding: "0.5rem 1rem",
                    fontWeight: 600,
                    fontSize: "0.875rem",
                    cursor: "pointer",
                  }}
                >
                  {act.label}
                </button>
              ))}
            </s-stack>
          </Form>
        )}
      </s-section>

      <s-section heading="Timeline">
        <s-stack direction="block" gap="small">
          {exchange.events.map((event) => (
            <s-box
              key={event.id}
              padding="base"
              borderWidth="base"
              borderRadius="base"
            >
              <s-stack direction="block" gap="small">
                <s-text>{event.type}</s-text>
                <s-text color="subdued">
                  {event.fromStatus ? `${event.fromStatus} → ` : ""}
                  {event.toStatus ?? event.message}
                </s-text>
              </s-stack>
            </s-box>
          ))}
        </s-stack>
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
