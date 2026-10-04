export const exchangeStatuses = [
  "REQUESTED",
  "INVENTORY_RESERVED",
  "APPROVED",
  "RETURN_PENDING",
  "RETURN_RECEIVED",
  "REPLACEMENT_FULFILLED",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
  "OUT_OF_STOCK",
  "RETURN_REJECTED",
  "FAILED",
] as const;

export type ExchangeStatus = (typeof exchangeStatuses)[number];

const terminalStatuses = new Set<ExchangeStatus>([
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
  "OUT_OF_STOCK",
  "RETURN_REJECTED",
  "FAILED",
]);

const allowedTransitions: Record<ExchangeStatus, ExchangeStatus[]> = {
  REQUESTED: ["INVENTORY_RESERVED", "APPROVED", "OUT_OF_STOCK", "CANCELLED", "FAILED"],
  INVENTORY_RESERVED: ["APPROVED", "EXPIRED", "CANCELLED", "FAILED"],
  APPROVED: ["RETURN_PENDING", "CANCELLED", "FAILED"],
  RETURN_PENDING: ["RETURN_RECEIVED", "RETURN_REJECTED", "CANCELLED", "FAILED"],
  RETURN_RECEIVED: ["REPLACEMENT_FULFILLED", "FAILED"],
  REPLACEMENT_FULFILLED: ["COMPLETED", "FAILED"],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
  OUT_OF_STOCK: [],
  RETURN_REJECTED: [],
  FAILED: [],
};

export function canTransitionExchange(
  from: ExchangeStatus,
  to: ExchangeStatus,
) {
  if (from === to) {
    return false;
  }
  return allowedTransitions[from]?.includes(to) ?? false;
}

export function assertExchangeTransition(
  from: ExchangeStatus,
  to: ExchangeStatus,
) {
  if (from === to) {
    return; // Idempotent no-op if already in target status
  }
  if (!canTransitionExchange(from, to)) {
    throw new Error(`Exchange cannot transition from ${from} to ${to}`);
  }
}

export function isTerminalExchangeStatus(status: ExchangeStatus) {
  return terminalStatuses.has(status);
}
