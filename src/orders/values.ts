import type { Brand } from '../shared/index.ts';

// Each branded value has a type guard (`isX`) for parsers and a smart constructor (`x`)
// that throws on invalid input. The constructor is for code that already knows the
// value is valid. Untrusted input goes through the guards, in src/api.

export type OrderId = Brand<string, 'OrderId'>;
export type CustomerId = Brand<string, 'CustomerId'>;
export type Sku = Brand<string, 'Sku'>;
/** Integer minor units (cents), never negative. */
export type Money = Brand<number, 'Money'>;
/** Positive integer. */
export type Quantity = Brand<number, 'Quantity'>;
/** ISO-8601 UTC timestamp, e.g. `2026-01-31T12:00:00.000Z`. */
export type Timestamp = Brand<string, 'Timestamp'>;

const ORDER_ID = /^ord_[a-z0-9]+$/;
const CUSTOMER_ID = /^cus_[a-z0-9]+$/;
const SKU = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/;

export function isOrderId(value: unknown): value is OrderId {
  return typeof value === 'string' && ORDER_ID.test(value);
}

export function isCustomerId(value: unknown): value is CustomerId {
  return typeof value === 'string' && CUSTOMER_ID.test(value);
}

export function isSku(value: unknown): value is Sku {
  return typeof value === 'string' && SKU.test(value);
}

export function isMoney(value: unknown): value is Money {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isQuantity(value: unknown): value is Quantity {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function isTimestamp(value: unknown): value is Timestamp {
  if (typeof value !== 'string') return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString() === value;
}

function refine<T>(guard: (value: unknown) => value is T, expected: string) {
  return (value: unknown): T => {
    if (!guard(value)) {
      throw new RangeError(`Invalid value ${JSON.stringify(value)}: expected ${expected}`);
    }
    return value;
  };
}

export const orderId = refine(isOrderId, 'an OrderId like "ord_1001"');
export const customerId = refine(isCustomerId, 'a CustomerId like "cus_42"');
export const sku = refine(isSku, 'a SKU like "MUG-BLUE"');
export const money = refine(isMoney, 'Money as non-negative integer minor units (cents)');
export const quantity = refine(isQuantity, 'a Quantity as a positive integer');
export const timestamp = refine(isTimestamp, 'an ISO-8601 UTC timestamp');

export function timestampFromDate(date: Date): Timestamp {
  return timestamp(date.toISOString());
}

export const ZERO_MONEY: Money = money(0);

export function addMoney(a: Money, b: Money): Money {
  return money(a + b);
}

export function multiplyMoney(amount: Money, factor: Quantity): Money {
  return money(amount * factor);
}

export function formatMoney(amount: Money): string {
  return `€${(amount / 100).toFixed(2)}`;
}
