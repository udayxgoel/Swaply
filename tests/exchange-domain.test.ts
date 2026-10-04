import assert from "node:assert/strict";
import test from "node:test";

import {
  assertExchangeTransition,
  canTransitionExchange,
  isTerminalExchangeStatus,
} from "../app/features/exchanges/status.ts";
import { isInsideExchangeWindow } from "../app/features/exchanges/eligibility.ts";
import { decideReservation } from "../app/features/inventory/reservations.ts";
import { calculatePriceDifferenceCents } from "../app/features/exchanges/price.ts";

test("exchange state machine allows the happy path", () => {
  assert.equal(canTransitionExchange("REQUESTED", "INVENTORY_RESERVED"), true);
  assert.equal(canTransitionExchange("INVENTORY_RESERVED", "APPROVED"), true);
  assert.equal(canTransitionExchange("APPROVED", "RETURN_PENDING"), true);
  assert.equal(canTransitionExchange("RETURN_PENDING", "RETURN_RECEIVED"), true);
  assert.equal(
    canTransitionExchange("RETURN_RECEIVED", "REPLACEMENT_FULFILLED"),
    true,
  );
  assert.equal(canTransitionExchange("REPLACEMENT_FULFILLED", "COMPLETED"), true);
});

test("exchange state machine rejects invalid shortcuts", () => {
  assert.throws(() => assertExchangeTransition("REQUESTED", "COMPLETED"));
  assert.equal(isTerminalExchangeStatus("COMPLETED"), true);
  assert.equal(canTransitionExchange("COMPLETED", "RETURN_PENDING"), false);
});

test("exchange window uses fulfillment date and configured days", () => {
  assert.equal(
    isInsideExchangeWindow({
      fulfilledAt: "2026-10-01T00:00:00.000Z",
      now: new Date("2026-10-30T23:59:59.000Z"),
      exchangeWindowDays: 30,
    }),
    true,
  );
  assert.equal(
    isInsideExchangeWindow({
      fulfilledAt: "2026-10-01T00:00:00.000Z",
      now: new Date("2026-11-01T00:00:01.000Z"),
      exchangeWindowDays: 30,
    }),
    false,
  );
});

test("reservation decision accounts for existing reservations", () => {
  assert.deepEqual(
    decideReservation(
      { available: 2, alreadyReserved: 1 },
      1,
      72,
      new Date("2026-10-04T00:00:00.000Z"),
    ),
    {
      ok: true,
      reservableQuantity: 1,
      expiresAt: new Date("2026-10-07T00:00:00.000Z"),
    },
  );
  assert.deepEqual(
    decideReservation({ available: 1, alreadyReserved: 1 }, 1, 72),
    { ok: false, reason: "OUT_OF_STOCK" },
  );
});

test("price difference keeps the sign for merchant review", () => {
  assert.equal(calculatePriceDifferenceCents(2500, 3000), 500);
  assert.equal(calculatePriceDifferenceCents(3000, 2500), -500);
});

