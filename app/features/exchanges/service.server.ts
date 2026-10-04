import type { ExchangeReason } from "@prisma/client";
import type { ExchangeStatus } from "./status";
import { assertExchangeTransition } from "./status";
import { decideReservation } from "../inventory/reservations";
import { calculatePriceDifferenceCents } from "./price";
import { hashPublicToken } from "../../services/security/token.server";
import { getProductVariantsForExchange } from "../../services/shopify/products.server";
import db from "../../db.server";

export async function transitionExchange({
  exchangeId,
  shopId,
  toStatus,
  actorType,
  actorId,
  message,
  idempotencyKey,
}: {
  exchangeId: string;
  shopId: string;
  toStatus: ExchangeStatus;
  actorType: "CUSTOMER" | "MERCHANT" | "SHOPIFY" | "SYSTEM";
  actorId?: string;
  message?: string;
  idempotencyKey?: string;
}) {
  return db.$transaction(async (tx) => {
    const exchange = await tx.exchange.findFirstOrThrow({
      where: { id: exchangeId, shopId },
      select: { id: true, status: true },
    });

    if (exchange.status === toStatus) {
      return exchange;
    }

    assertExchangeTransition(exchange.status as ExchangeStatus, toStatus);

    const updated = await tx.exchange.update({
      where: { id: exchange.id },
      data: {
        status: toStatus,
        approvedAt: toStatus === "APPROVED" ? new Date() : undefined,
        completedAt: toStatus === "COMPLETED" ? new Date() : undefined,
        cancelledAt: toStatus === "CANCELLED" ? new Date() : undefined,
      },
    });

    await tx.exchangeEvent.create({
      data: {
        exchangeId: exchange.id,
        type: "STATUS_CHANGED",
        fromStatus: exchange.status,
        toStatus,
        actorType,
        actorId,
        message,
        idempotencyKey,
      },
    });

    return updated;
  });
}

export async function submitCustomerExchange({
  token,
  reason,
  reasonNote,
  requestedVariantId,
}: {
  token: string;
  reason: ExchangeReason;
  reasonNote?: string;
  requestedVariantId: string;
}): Promise<{ ok: true; exchangeId: string } | { ok: false; error: string }> {
  const tokenHash = hashPublicToken(token);
  const link = await db.customerExchangeLink.findUnique({
    where: { tokenHash },
    include: {
      exchange: {
        include: {
          items: true,
          shop: true,
        },
      },
    },
  });

  if (!link || link.expiresAt.getTime() < Date.now()) {
    return { ok: false, error: "Exchange link has expired or is invalid." };
  }

  const exchange = link.exchange;
  const item = exchange.items[0];

  if (!item) {
    return { ok: false, error: "No exchangeable line item found on this order." };
  }

  const productData = await getProductVariantsForExchange(
    exchange.shop.shopDomain,
    item.originalProductId,
  );

  const targetVariant = productData?.variants.find(
    (v) => v.id === requestedVariantId,
  );

  if (!targetVariant) {
    return { ok: false, error: "The requested size/variant could not be found." };
  }

  if (!targetVariant.availableForSale) {
    return { ok: false, error: "The selected size is currently not available for sale." };
  }

  const now = new Date();
  const activeReservations = await db.inventoryReservation.aggregate({
    where: {
      shopId: exchange.shopId,
      shopifyVariantId: targetVariant.id,
      status: "HELD",
      expiresAt: { gt: now },
    },
    _sum: { quantity: true },
  });

  const alreadyReserved = activeReservations._sum.quantity ?? 0;
  const decision = decideReservation(
    { available: targetVariant.totalInventory, alreadyReserved },
    item.quantity,
    exchange.shop.reservationTtlHours,
    now,
  );

  if (!decision.ok) {
    return {
      ok: false,
      error:
        decision.reason === "OUT_OF_STOCK"
          ? `Size ${targetVariant.size || targetVariant.title} is currently out of stock.`
          : "Invalid quantity requested.",
    };
  }

  const requestedPriceCents = Math.round(parseFloat(targetVariant.price) * 100);
  const priceDifferenceCents = calculatePriceDifferenceCents(
    0, // Original price or diff
    requestedPriceCents,
  );

  return db.$transaction(async (tx) => {
    await tx.exchangeItem.update({
      where: { id: item.id },
      data: {
        requestedVariantId: targetVariant.id,
        requestedVariantTitle: targetVariant.title,
        requestedSize: targetVariant.size || targetVariant.title,
        requestedInventoryItemId: targetVariant.inventoryItemId,
        priceDifferenceCents,
      },
    });

    await tx.inventoryReservation.create({
      data: {
        exchangeId: exchange.id,
        shopId: exchange.shopId,
        shopifyVariantId: targetVariant.id,
        shopifyInventoryItemId: targetVariant.inventoryItemId,
        quantity: item.quantity,
        status: "HELD",
        expiresAt: decision.expiresAt,
      },
    });

    await tx.exchange.update({
      where: { id: exchange.id },
      data: {
        status: "INVENTORY_RESERVED",
        reason,
        reasonNote,
      },
    });

    await tx.exchangeEvent.create({
      data: {
        exchangeId: exchange.id,
        type: "INVENTORY_RESERVED",
        fromStatus: exchange.status,
        toStatus: "INVENTORY_RESERVED",
        actorType: "CUSTOMER",
        message: `Customer reserved size ${targetVariant.size || targetVariant.title}`,
      },
    });

    await tx.customerExchangeLink.update({
      where: { id: link.id },
      data: { usedAt: now },
    });

    return { ok: true, exchangeId: exchange.id };
  });
}
