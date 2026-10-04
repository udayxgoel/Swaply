import db from "../db.server";

export async function ensureShop(shopDomain: string) {
  return db.shop.upsert({
    where: { shopDomain },
    create: {
      shopDomain,
      settings: { create: {} },
    },
    update: {},
  });
}

