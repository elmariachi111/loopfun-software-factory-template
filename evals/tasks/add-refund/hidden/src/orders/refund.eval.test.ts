import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { orderArb, timestampArb } from '../testing/index.ts';
import {
  applyAction,
  availableActions,
  formatReceipt,
  TransitionError,
  type Order,
} from './index.ts';

type Shipped = Extract<Order, { status: 'shipped' }>;

const shippedArb = orderArb.filter((o): o is Shipped => o.status === 'shipped');
const notShippedArb = orderArb.filter((o) => o.status !== 'shipped');

describe('refund', () => {
  test('a shipped order can be refunded, keeping what was paid', () => {
    fc.assert(
      fc.property(shippedArb, timestampArb, (order, at) => {
        expect(availableActions(order)).toContain('refund');
        const refunded = applyAction(order, { type: 'refund' }, at);
        expect(refunded.status).toBe('refunded');
        expect(refunded.id).toBe(order.id);
        expect(refunded.lines).toEqual(order.lines);
        expect('refundedAt' in refunded ? refunded.refundedAt : undefined).toBe(at);
        expect('amountPaid' in refunded ? refunded.amountPaid : undefined).toBe(order.amountPaid);
        expect(availableActions(refunded)).toEqual([]);
        expect(formatReceipt(refunded)).toMatch(/refunded/);
      }),
    );
  });

  test('no other order can be refunded', () => {
    fc.assert(
      fc.property(notShippedArb, timestampArb, (order, at) => {
        expect(availableActions(order)).not.toContain('refund');
        expect(() => applyAction(order, { type: 'refund' }, at)).toThrow(TransitionError);
      }),
    );
  });
});
