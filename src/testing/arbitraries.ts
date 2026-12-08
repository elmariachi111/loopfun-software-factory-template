// fast-check generators for domain values, shared by property tests in several modules.
// They build orders only through the domain's own functions, never as literals,
// so every generated order is one the real code could produce.

import fc from 'fast-check';
import {
  addLine,
  applyAction,
  availableActions,
  createDraft,
  customerId,
  money,
  orderId,
  quantity,
  sku,
  timestamp,
  type DraftOrder,
  type Order,
  type OrderAction,
  type OrderActionType,
  type Timestamp,
} from '../orders/index.ts';

const MIN_TIME = Date.UTC(2020, 0, 1);
const MAX_TIME = Date.UTC(2030, 0, 1);

export const timestampArb: fc.Arbitrary<Timestamp> = fc
  .integer({ min: MIN_TIME, max: MAX_TIME })
  .map((ms) => timestamp(new Date(ms).toISOString()));

const lineArb = fc.record({
  sku: fc.stringMatching(/^[A-Z0-9]{1,6}(?:-[A-Z0-9]{1,4})?$/).map((raw) => sku(raw)),
  name: fc.string({ minLength: 1, maxLength: 24 }),
  quantity: fc.integer({ min: 1, max: 50 }).map((n) => quantity(n)),
  unitPrice: fc.integer({ min: 0, max: 100_000 }).map((n) => money(n)),
});

export const draftArb: fc.Arbitrary<DraftOrder> = fc
  .record({
    id: fc.stringMatching(/^[a-z0-9]{1,8}$/).map((raw) => orderId(`ord_${raw}`)),
    customer: fc.stringMatching(/^[a-z0-9]{1,8}$/).map((raw) => customerId(`cus_${raw}`)),
    createdAt: timestampArb,
    lines: fc.array(lineArb, { maxLength: 5 }),
  })
  .map(({ id, customer, createdAt, lines }) =>
    lines.reduce(addLine, createDraft(id, customer, createdAt)),
  );

export const actionArb: fc.Arbitrary<OrderAction> = fc.oneof(
  fc.constant({ type: 'place' } as const),
  fc.constant({ type: 'pay' } as const),
  fc.constant({ type: 'ship' } as const),
  fc
    .constantFrom('customer-request', 'out-of-stock', 'payment-timeout')
    .map((reason) => ({ type: 'cancel', reason }) as const),
);

export function toAction(type: OrderActionType): OrderAction {
  return type === 'cancel' ? { type, reason: 'customer-request' } : { type };
}

/** Any order reachable from a draft by a sequence of allowed actions. */
export const orderArb: fc.Arbitrary<Order> = fc
  .tuple(draftArb, fc.array(fc.nat(), { maxLength: 5 }), timestampArb)
  .map(([draft, choices, at]) =>
    choices.reduce<Order>((order, choice) => {
      const allowed = availableActions(order);
      const type = allowed[choice % Math.max(allowed.length, 1)];
      return type === undefined ? order : applyAction(order, toAction(type), at);
    }, draft),
  );
