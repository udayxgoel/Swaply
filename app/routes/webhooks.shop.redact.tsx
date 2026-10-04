import type { ActionFunctionArgs } from "react-router";

import db from "../db.server";
import { authenticate } from "../shopify.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.info("Received compliance webhook", { shop, topic });

  await db.shop.deleteMany({ where: { shopDomain: shop } });

  return new Response();
};

