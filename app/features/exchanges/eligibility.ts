export type ExchangeWindowInput = {
  fulfilledAt: Date | string | null;
  now?: Date;
  exchangeWindowDays: number;
};

export function isInsideExchangeWindow({
  fulfilledAt,
  now = new Date(),
  exchangeWindowDays,
}: ExchangeWindowInput) {
  if (!fulfilledAt || exchangeWindowDays < 1) {
    return false;
  }

  const fulfilledDate =
    fulfilledAt instanceof Date ? fulfilledAt : new Date(fulfilledAt);
  const closesAt = new Date(fulfilledDate);
  closesAt.setUTCDate(closesAt.getUTCDate() + exchangeWindowDays);

  return now.getTime() <= closesAt.getTime();
}

export type EligibleLineItem = {
  quantity: number;
  productId: string | null;
  variantId: string | null;
  refundableQuantity?: number | null;
};

export function isLineItemEligibleForSizeExchange(item: EligibleLineItem) {
  return Boolean(
    item.productId &&
      item.variantId &&
      item.quantity > 0 &&
      (item.refundableQuantity == null || item.refundableQuantity > 0),
  );
}

