import { z } from 'zod';
import {
  isCustomerId,
  isMoney,
  isOrderId,
  isQuantity,
  isSku,
  isTimestamp,
  type CustomerId,
  type Money,
  type Order,
  type OrderAction,
  type OrderId,
  type Quantity,
  type Sku,
  type Timestamp,
} from '../orders/index.ts';

// Parse, don't validate: JSON from the network becomes domain types here, at the edge.
// The domain's own type guards define what is valid, so the rules live in one place.

const orderIdSchema = z.custom<OrderId>(isOrderId, 'expected an OrderId like "ord_1001"');
const customerIdSchema = z.custom<CustomerId>(isCustomerId, 'expected a CustomerId like "cus_42"');
const skuSchema = z.custom<Sku>(isSku, 'expected a SKU like "MUG-BLUE"');
const moneySchema = z.custom<Money>(isMoney, 'expected non-negative integer cents');
const quantitySchema = z.custom<Quantity>(isQuantity, 'expected a positive integer');
const timestampSchema = z.custom<Timestamp>(isTimestamp, 'expected an ISO-8601 UTC timestamp');

const lineSchema = z.object({
  sku: skuSchema,
  name: z.string().min(1),
  quantity: quantitySchema,
  unitPrice: moneySchema,
});

const base = {
  id: orderIdSchema,
  customerId: customerIdSchema,
  createdAt: timestampSchema,
};

const nonEmptyLines = z.tuple([lineSchema], lineSchema);

const orderSchema = z.discriminatedUnion('status', [
  z.object({ ...base, status: z.literal('draft'), lines: z.array(lineSchema) }),
  z.object({
    ...base,
    status: z.literal('placed'),
    lines: nonEmptyLines,
    placedAt: timestampSchema,
  }),
  z.object({
    ...base,
    status: z.literal('paid'),
    lines: nonEmptyLines,
    placedAt: timestampSchema,
    paidAt: timestampSchema,
    amountPaid: moneySchema,
  }),
  z.object({
    ...base,
    status: z.literal('shipped'),
    lines: nonEmptyLines,
    placedAt: timestampSchema,
    paidAt: timestampSchema,
    amountPaid: moneySchema,
    shippedAt: timestampSchema,
  }),
  z.object({
    ...base,
    status: z.literal('cancelled'),
    lines: z.array(lineSchema),
    cancelledAt: timestampSchema,
    cancelledFrom: z.enum(['draft', 'placed']),
    reason: z.enum(['customer-request', 'out-of-stock', 'payment-timeout']),
  }),
]);

const orderActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('place') }),
  z.object({ type: z.literal('pay') }),
  z.object({ type: z.literal('ship') }),
  z.object({
    type: z.literal('cancel'),
    reason: z.enum(['customer-request', 'out-of-stock', 'payment-timeout']),
  }),
]);

/** Throws a `ZodError` that names the offending path when the payload is not an `Order`. */
export function parseOrder(input: unknown): Order {
  return orderSchema.parse(input);
}

export function parseOrders(input: unknown): readonly Order[] {
  return z.object({ orders: z.array(orderSchema) }).parse(input).orders;
}

export function parseOrderAction(input: unknown): OrderAction {
  return orderActionSchema.parse(input);
}
