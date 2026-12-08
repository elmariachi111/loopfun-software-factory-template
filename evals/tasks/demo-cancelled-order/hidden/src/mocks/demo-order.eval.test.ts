import { expect, test } from 'vitest';
import { createOrderStore } from './store.ts';

test('the mock API has the cancelled demo order ord_1005', () => {
  const order = createOrderStore()
    .list()
    .find((o) => o.id === 'ord_1005');
  expect(order?.customerId).toBe('cus_13');
  expect(order?.status).toBe('cancelled');
  expect(order?.lines).toHaveLength(3);
  expect(order && 'cancelledFrom' in order ? order.cancelledFrom : undefined).toBe('placed');
  expect(order && 'reason' in order ? order.reason : undefined).toBe('out-of-stock');
});

test('the other demo orders are still there', () => {
  const ids = createOrderStore()
    .list()
    .map((o) => o.id);
  expect(ids).toEqual(expect.arrayContaining(['ord_1001', 'ord_1002', 'ord_1003', 'ord_1004']));
});
