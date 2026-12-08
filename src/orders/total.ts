import type { OrderLine } from './order.ts';
import { addMoney, type Money, multiplyMoney, ZERO_MONEY } from './values.ts';

export function lineTotal(line: OrderLine): Money {
  return multiplyMoney(line.unitPrice, line.quantity);
}

export function orderTotal(order: { readonly lines: readonly OrderLine[] }): Money {
  return order.lines.reduce((sum, line) => addMoney(sum, lineTotal(line)), ZERO_MONEY);
}
