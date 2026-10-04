import type { ActionFunctionArgs } from "react-router";

import db from "../db.server";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { payload, shop, topic } = await authenticate.webhook(request);

  console.info("Received compliance webhook", { shop, topic });

  const events = await complianceEvents(shop, "WEBHOOK_RECEIVED", payload);
  if (events.length > 0) {
    await db.exchangeEvent.createMany({
      data: events,
      skipDuplicates: true,
    });
  }

  return new Response();
};

async function complianceEvents(
  shopDomain: string,
  type: "WEBHOOK_RECEIVED",
  payload: unknown,
) {
  const shop = await db.shop.findUnique({ where: { shopDomain } });

  if (!shop) {
    return [];
  }

  const customerId = getShopifyCustomerId(payload);
  const customerEmail = getShopifyCustomerEmail(payload);

  if (!customerId && !customerEmail) {
    return [];
  }

  const exchanges = await db.exchange.findMany({
    where: {
      shopId: shop.id,
      customer: {
        OR: [
          ...(customerId ? [{ shopifyCustomerId: customerId }] : []),
          ...(customerEmail ? [{ email: customerEmail }] : []),
        ],
      },
    },
    select: { id: true },
    take: 100,
  });

  return exchanges.map((exchange) => ({
    exchangeId: exchange.id,
    type,
    actorType: "SHOPIFY" as const,
    message: "Customer data request received",
    metadata: payload as object,
    idempotencyKey: `customers/data_request:${exchange.id}`,
  }));
}

function getShopifyCustomerId(payload: unknown): string | null {
  if (
    payload &&
    typeof payload === "object" &&
    "customer" in payload &&
    payload.customer &&
    typeof payload.customer === "object" &&
    "id" in payload.customer
  ) {
    return String(payload.customer.id);
  }
  return null;
}

function getShopifyCustomerEmail(payload: unknown): string | null {
  if (
    payload &&
    typeof payload === "object" &&
    "customer" in payload &&
    payload.customer &&
    typeof payload.customer === "object" &&
    "email" in payload.customer &&
    typeof payload.customer.email === "string"
  ) {
    return payload.customer.email;
  }
  return null;
}
