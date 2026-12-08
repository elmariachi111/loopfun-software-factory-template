import { describe, expect, test } from 'vitest';
import {
  addMoney,
  customerId,
  formatMoney,
  isCustomerId,
  isMoney,
  isOrderId,
  isQuantity,
  isSku,
  isTimestamp,
  money,
  multiplyMoney,
  orderId,
  quantity,
  sku,
  timestamp,
  timestampFromDate,
} from './values.ts';

// Edge cases for the branded values. Mutation testing (npm run mutation) showed these
// guards were only exercised indirectly; boundaries like 0, -1 and 2^53 need direct tests.

describe('guards', () => {
  test.each([
    [isOrderId, 'ord_1', true],
    [isOrderId, 'ord_', false],
    [isOrderId, 'ORD_1', false],
    [isOrderId, 'xord_1', false],
    [isOrderId, 'ord_1 ', false],
    [isOrderId, 1, false],
    [isCustomerId, 'cus_9a', true],
    [isCustomerId, 'cus-9', false],
    [isCustomerId, 'cus_9a\n', false],
    [isSku, 'MUG-BLUE', true],
    [isSku, 'MUG', true],
    [isSku, 'mug', false],
    [isSku, 'MUG-', false],
    [isSku, '-MUG', false],
    [isSku, 'MUG--BLUE', false],
    [isMoney, 0, true],
    [isMoney, 1, true],
    [isMoney, -1, false],
    [isMoney, 1.5, false],
    [isMoney, Number.MAX_SAFE_INTEGER + 1, false],
    [isMoney, '1', false],
    [isQuantity, 1, true],
    [isQuantity, 0, false],
    [isQuantity, 2.5, false],
    [isQuantity, '1', false],
    [isTimestamp, '2026-01-01T00:00:00.000Z', true],
    [isTimestamp, '2026-01-01', false],
    [isTimestamp, '2026-01-01T00:00:00Z', false],
    [isTimestamp, 'not a date', false],
    [isTimestamp, 0, false],
  ] as const)('%o(%o) is %o', (guard: (v: unknown) => boolean, value, expected) => {
    expect(guard(value)).toBe(expected);
  });
});

describe('smart constructors', () => {
  test('return the value when valid', () => {
    expect(orderId('ord_7')).toBe('ord_7');
    expect(customerId('cus_7')).toBe('cus_7');
    expect(sku('TEA')).toBe('TEA');
    expect(money(0)).toBe(0);
    expect(quantity(3)).toBe(3);
    expect(timestamp('2026-01-01T00:00:00.000Z')).toBe('2026-01-01T00:00:00.000Z');
  });

  test.each([
    [() => orderId('x'), 'Invalid value "x": expected an OrderId like "ord_1001"'],
    [() => customerId('x'), 'Invalid value "x": expected a CustomerId like "cus_42"'],
    [() => sku('x'), 'Invalid value "x": expected a SKU like "MUG-BLUE"'],
    [
      () => money(-1),
      'Invalid value -1: expected Money as non-negative integer minor units (cents)',
    ],
    [() => quantity(0), 'Invalid value 0: expected a Quantity as a positive integer'],
    [() => timestamp('2026'), 'Invalid value "2026": expected an ISO-8601 UTC timestamp'],
  ])('throw a RangeError that says what was expected (%#)', (make, message) => {
    expect(make).toThrow(new RangeError(message));
  });
});

describe('money arithmetic and formatting', () => {
  test('adds and multiplies in integer cents', () => {
    expect(addMoney(money(150), money(275))).toBe(425);
    expect(multiplyMoney(money(1250), quantity(3))).toBe(3750);
  });

  test('formats cents as euros with two decimals', () => {
    expect(formatMoney(money(0))).toBe('€0.00');
    expect(formatMoney(money(5))).toBe('€0.05');
    expect(formatMoney(money(123456))).toBe('€1234.56');
  });

  test('timestampFromDate keeps millisecond precision in UTC', () => {
    expect(timestampFromDate(new Date(Date.UTC(2026, 4, 6, 7, 8, 9, 10)))).toBe(
      '2026-05-06T07:08:09.010Z',
    );
  });
});
