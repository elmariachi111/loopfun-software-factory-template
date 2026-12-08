import { assertNever, formatPrice } from '../shared/index.ts';
import type { Money } from './values.ts';

export function receipt(total: Money, kind: 'short'): string {
  switch (kind) {
    case 'short':
      return `Total ${formatPrice(total)}`;
    default:
      return assertNever(kind);
  }
}
