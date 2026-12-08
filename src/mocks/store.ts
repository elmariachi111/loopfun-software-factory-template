import {
  addLine,
  applyAction,
  createDraft,
  customerId,
  isPlaceable,
  money,
  orderId,
  pay,
  place,
  quantity,
  ship,
  sku,
  timestamp,
  type DraftOrder,
  type Order,
  type OrderAction,
  type OrderId,
  type PlacedOrder,
  type Timestamp,
} from '../orders/index.ts';

// An in-memory stand-in for a real backend. Replace src/mocks with your API.

const T0 = timestamp('2026-01-05T09:00:00.000Z');
const T1 = timestamp('2026-01-05T09:30:00.000Z');
const T2 = timestamp('2026-01-06T10:00:00.000Z');

function draft(id: string, customer: string): DraftOrder {
  const empty = createDraft(orderId(id), customerId(customer), T0);
  const withMug = addLine(empty, {
    sku: sku('MUG-BLUE'),
    name: 'Blue mug',
    quantity: quantity(2),
    unitPrice: money(1250),
  });
  return addLine(withMug, {
    sku: sku('TEA-EARL'),
    name: 'Earl Grey, 250 g',
    quantity: quantity(1),
    unitPrice: money(899),
  });
}

function placed(id: string, customer: string): PlacedOrder {
  const order = draft(id, customer);
  if (!isPlaceable(order)) throw new Error(`seed order ${id} has no lines`);
  return place(order, T1);
}

export function seedOrders(): Order[] {
  return [
    draft('ord_1001', 'cus_42'),
    placed('ord_1002', 'cus_7'),
    pay(placed('ord_1003', 'cus_7'), T2),
    ship(pay(placed('ord_1004', 'cus_99'), T2), T2),
  ];
}

export interface OrderStore {
  list(): readonly Order[];
  /** Returns `undefined` when the order does not exist. Throws `TransitionError` when not allowed. */
  apply(id: OrderId, action: OrderAction, at: Timestamp): Order | undefined;
}

export function createOrderStore(initial: readonly Order[] = seedOrders()): OrderStore {
  const orders = new Map(initial.map((order) => [order.id, order]));
  return {
    list: () => [...orders.values()],
    apply(id, action, at) {
      const order = orders.get(id);
      if (!order) return undefined;
      const next = applyAction(order, action, at);
      orders.set(id, next);
      return next;
    },
  };
}
