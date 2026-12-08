import { assertNever } from '../shared/index.ts';
import type {
  CancellationReason,
  CancelledOrder,
  DraftOrder,
  NonEmptyArray,
  Order,
  OrderLine,
  PaidOrder,
  PlacedOrder,
  ShippedOrder,
} from './order.ts';
import { orderTotal } from './total.ts';
import type { CustomerId, OrderId, Timestamp } from './values.ts';

// Each transition's parameter type is the only state it can start from.
// `ship(placedOrder)` is a compile error, not a runtime check.
// Time is always passed in, never read from the clock, so the domain stays deterministic.

export function createDraft(id: OrderId, customerId: CustomerId, at: Timestamp): DraftOrder {
  return { id, customerId, createdAt: at, status: 'draft', lines: [] };
}

export function addLine(order: DraftOrder, line: OrderLine): DraftOrder {
  return { ...order, lines: [...order.lines, line] };
}

export type PlaceableDraft = DraftOrder & { readonly lines: NonEmptyArray<OrderLine> };

export function isPlaceable(order: DraftOrder): order is PlaceableDraft {
  return order.lines.length > 0;
}

export function place(order: PlaceableDraft, at: Timestamp): PlacedOrder {
  return { ...order, status: 'placed', placedAt: at };
}

export function pay(order: PlacedOrder, at: Timestamp): PaidOrder {
  return { ...order, status: 'paid', paidAt: at, amountPaid: orderTotal(order) };
}

export function ship(order: PaidOrder, at: Timestamp): ShippedOrder {
  return { ...order, status: 'shipped', shippedAt: at };
}

export function cancel(
  order: DraftOrder | PlacedOrder,
  reason: CancellationReason,
  at: Timestamp,
): CancelledOrder {
  return {
    id: order.id,
    customerId: order.customerId,
    createdAt: order.createdAt,
    lines: order.lines,
    status: 'cancelled',
    cancelledAt: at,
    cancelledFrom: order.status,
    reason,
  };
}

/** Actions as data, for code that only learns the action at runtime (UI, API). */
export type OrderAction =
  | { readonly type: 'place' }
  | { readonly type: 'pay' }
  | { readonly type: 'ship' }
  | { readonly type: 'cancel'; readonly reason: CancellationReason };

export type OrderActionType = OrderAction['type'];

export function availableActions(order: Order): readonly OrderActionType[] {
  switch (order.status) {
    case 'draft':
      return isPlaceable(order) ? ['place', 'cancel'] : ['cancel'];
    case 'placed':
      return ['pay', 'cancel'];
    case 'paid':
      return ['ship'];
    case 'shipped':
    case 'cancelled':
      return [];
    default:
      return assertNever(order, 'order status');
  }
}

export class TransitionError extends Error {
  readonly orderId: OrderId;
  readonly action: OrderActionType;

  constructor(order: Order, action: OrderActionType) {
    super(
      `Cannot ${action} order ${order.id} in status "${order.status}". ` +
        `Allowed actions: ${availableActions(order).join(', ') || 'none'}.`,
    );
    this.name = 'TransitionError';
    this.orderId = order.id;
    this.action = action;
  }
}

/** Runtime dispatch over the typed transitions above. Throws `TransitionError` if not allowed. */
export function applyAction(order: Order, action: OrderAction, at: Timestamp): Order {
  switch (action.type) {
    case 'place':
      if (order.status === 'draft' && isPlaceable(order)) return place(order, at);
      break;
    case 'pay':
      if (order.status === 'placed') return pay(order, at);
      break;
    case 'ship':
      if (order.status === 'paid') return ship(order, at);
      break;
    case 'cancel':
      if (order.status === 'draft' || order.status === 'placed') {
        return cancel(order, action.reason, at);
      }
      break;
    default:
      return assertNever(action, 'order action');
  }
  throw new TransitionError(order, action.type);
}
