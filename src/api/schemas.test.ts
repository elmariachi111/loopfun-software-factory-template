import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { ZodError } from 'zod';
import { orderArb } from '../testing/index.ts';
import { parseOrder, parseOrders } from './schemas.ts';

function thrownBy(fn: () => unknown): unknown {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error;
  }
}

describe('parseOrder', () => {
  test('round-trips every reachable order through JSON', () => {
    fc.assert(
      fc.property(orderArb, (order) => {
        expect(parseOrder(JSON.parse(JSON.stringify(order)))).toEqual(order);
      }),
    );
  });

  test('names the offending field when the payload is not an order', () => {
    const payload = {
      id: 'ord_1',
      customerId: 'cus_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      status: 'placed',
      lines: [],
      placedAt: '2026-01-01T00:00:00.000Z',
    };
    // A placed order must have at least one line.
    expect(() => parseOrder(payload)).toThrow(/lines/);
  });

  test('rejects negative money', () => {
    const payload = {
      id: 'ord_1',
      customerId: 'cus_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      status: 'draft',
      lines: [{ sku: 'MUG', name: 'Mug', quantity: 1, unitPrice: -5 }],
    };
    expect(() => parseOrder(payload)).toThrow(/unitPrice/);
  });

  // Fuzzing the boundary: whatever arrives over the network, the parser either returns
  // an order or throws a ZodError. It never crashes with anything else.
  test.each([
    ['parseOrder', parseOrder],
    ['parseOrders', parseOrders],
  ])('%s fails only with ZodError on arbitrary input', (_, parse) => {
    fc.assert(
      fc.property(fc.anything(), (input) => {
        const error = thrownBy(() => parse(input));
        expect(error === undefined || error instanceof ZodError).toBe(true);
      }),
    );
  });
});
