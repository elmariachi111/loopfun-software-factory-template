import { type Money } from '../orders/index.ts';
import { formatPrice as price } from '../shared/index.ts';

export function Total({ amount }: { amount: Money }) {
  return <strong title={price(amount)}>{price(amount)}</strong>;
}
