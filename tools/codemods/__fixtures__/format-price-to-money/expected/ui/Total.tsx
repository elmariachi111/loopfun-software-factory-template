import { type Money, formatMoney } from '../orders/index.ts';

export function Total({ amount }: { amount: Money }) {
  return <strong title={formatMoney(amount)}>{formatMoney(amount)}</strong>;
}
