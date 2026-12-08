// Public surface of the orders module. Code outside src/orders imports only from here.
// Keep it small: knip fails verify on exports nobody uses.
export type { DraftOrder, Order, PlacedOrder } from './order.ts';
export {
  addLine,
  applyAction,
  availableActions,
  createDraft,
  isPlaceable,
  pay,
  place,
  ship,
  TransitionError,
  type OrderAction,
  type OrderActionType,
} from './transitions.ts';
export { orderTotal } from './total.ts';
export { formatReceipt } from './receipt.ts';
export {
  customerId,
  formatMoney,
  isCustomerId,
  isMoney,
  isOrderId,
  isQuantity,
  isSku,
  isTimestamp,
  money,
  orderId,
  quantity,
  sku,
  timestamp,
  timestampFromDate,
  type CustomerId,
  type Money,
  type OrderId,
  type Quantity,
  type Sku,
  type Timestamp,
} from './values.ts';
