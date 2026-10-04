import type { ActionFunctionArgs } from "react-router";

import db from "../db.server";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { payload, shop, topic } = await authenticate.webhook(request);
  const customerId = getShopifyCustomerId(payload);

  console.info("Received compliance webhook", { shop, topic });

  if (customerId) {
    await db.customer.updateMany({
      where: { shop: { shopDomain: shop }, shopifyCustomerId: customerId },
      data: {
        email: null,
        firstName: null,
        lastName: null,
      },
    });
  }

  return new Response();
};

function getShopifyCustomerId(payload: unknown) {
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

