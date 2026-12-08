import fc from 'fast-check';
import { expect, test } from 'vitest';
import {
  addLine,
  createDraft,
  customerId,
  money,
  orderId,
  orderTotal,
  quantity,
  sku,
  timestamp,
} from './index.ts';

const draft = createDraft(
  orderId('ord_1'),
  customerId('cus_1'),
  timestamp('2026-01-05T09:00:00.000Z'),
);

test('12 mugs at €12.50 cost €150.00', () => {
  const order = addLine(draft, {
    sku: sku('MUG-BLUE'),
    name: 'Blue mug',
    quantity: quantity(12),
    unitPrice: money(1250),
  });
  expect(orderTotal(order)).toBe(15_000);
});

test('a line costs quantity times unit price, for any quantity', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 1000 }),
      fc.integer({ min: 0, max: 10_000 }),
      (n, cents) => {
        const order = addLine(draft, {
          sku: sku('X-1'),
          name: 'Item',
          quantity: quantity(n),
          unitPrice: money(cents),
        });
        expect(orderTotal(order)).toBe(n * cents);
      },
    ),
  );
});
