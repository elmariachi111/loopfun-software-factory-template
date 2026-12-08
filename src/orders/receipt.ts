import { assertNever } from '../shared/index.ts';
import type { Order } from './order.ts';
import { lineTotal, orderTotal } from './total.ts';
import { formatMoney } from './values.ts';

function statusLine(order: Order): string {
  switch (order.status) {
    case 'draft':
      return 'Status: draft';
    case 'placed':
      return `Status: placed at ${order.placedAt}`;
    case 'paid':
      return `Status: paid ${formatMoney(order.amountPaid)} at ${order.paidAt}`;
    case 'shipped':
      return `Status: shipped at ${order.shippedAt}`;
    case 'cancelled':
      return `Status: cancelled (${order.reason}) at ${order.cancelledAt}`;
    default:
      return assertNever(order, 'order status');
  }
}

/** Plain-text receipt. The output format is pinned by a golden test. */
export function formatReceipt(order: Order): string {
  const lines = order.lines.map(
    (line) =>
      `  ${String(line.quantity).padStart(3)} x ${line.name.padEnd(24)} ${formatMoney(lineTotal(line)).padStart(10)}`,
  );
  return [
    `Order ${order.id}`,
    `Customer ${order.customerId}`,
    `Created ${order.createdAt}`,
    '',
    ...(lines.length > 0 ? lines : ['  (no items)']),
    '',
    `  ${'Total'.padEnd(30)} ${formatMoney(orderTotal(order)).padStart(10)}`,
    statusLine(order),
    '',
  ].join('\n');
}
