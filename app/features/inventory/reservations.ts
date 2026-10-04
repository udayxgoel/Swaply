export type InventoryLevel = {
  available: number;
  alreadyReserved: number;
};

export type ReservationDecision =
  | { ok: true; reservableQuantity: number; expiresAt: Date }
  | { ok: false; reason: "OUT_OF_STOCK" | "INVALID_QUANTITY" };

export function decideReservation(
  level: InventoryLevel,
  requestedQuantity: number,
  ttlHours: number,
  now = new Date(),
): ReservationDecision {
  if (requestedQuantity < 1 || ttlHours < 1) {
    return { ok: false, reason: "INVALID_QUANTITY" };
  }

  const reservableQuantity = level.available - level.alreadyReserved;

  if (reservableQuantity < requestedQuantity) {
    return { ok: false, reason: "OUT_OF_STOCK" };
  }

  const expiresAt = new Date(now);
  expiresAt.setUTCHours(expiresAt.getUTCHours() + ttlHours);

  return { ok: true, reservableQuantity, expiresAt };
}

