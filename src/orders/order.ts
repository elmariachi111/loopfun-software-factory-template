import type { CustomerId, Money, OrderId, Quantity, Sku, Timestamp } from './values.ts';

export type NonEmptyArray<T> = readonly [T, ...T[]];

export interface OrderLine {
  readonly sku: Sku;
  readonly name: string;
  readonly quantity: Quantity;
  readonly unitPrice: Money;
}

export type CancellationReason = 'customer-request' | 'out-of-stock' | 'payment-timeout';

interface OrderBase {
  readonly id: OrderId;
  readonly customerId: CustomerId;
  readonly createdAt: Timestamp;
}

// Each state carries exactly the fields that exist in that state. A draft has no
// `placedAt`, and only paid orders and later have `paidAt`. A placed order always
// has at least one line, so that rule is a type, not a runtime check.

export interface DraftOrder extends OrderBase {
  readonly status: 'draft';
  readonly lines: readonly OrderLine[];
}

export interface PlacedOrder extends OrderBase {
  readonly status: 'placed';
  readonly lines: NonEmptyArray<OrderLine>;
  readonly placedAt: Timestamp;
}

export interface PaidOrder extends OrderBase {
  readonly status: 'paid';
  readonly lines: NonEmptyArray<OrderLine>;
  readonly placedAt: Timestamp;
  readonly paidAt: Timestamp;
  readonly amountPaid: Money;
}

export interface ShippedOrder extends OrderBase {
  readonly status: 'shipped';
  readonly lines: NonEmptyArray<OrderLine>;
  readonly placedAt: Timestamp;
  readonly paidAt: Timestamp;
  readonly amountPaid: Money;
  readonly shippedAt: Timestamp;
}

export interface CancelledOrder extends OrderBase {
  readonly status: 'cancelled';
  readonly lines: readonly OrderLine[];
  readonly cancelledAt: Timestamp;
  readonly cancelledFrom: 'draft' | 'placed';
  readonly reason: CancellationReason;
}

export type Order = DraftOrder | PlacedOrder | PaidOrder | ShippedOrder | CancelledOrder;
export type OrderStatus = Order['status'];
