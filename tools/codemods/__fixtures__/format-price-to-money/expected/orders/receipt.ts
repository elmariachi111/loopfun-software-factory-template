import { assertNever } from '../shared/index.ts';
import type { Money } from './values.ts';
import { formatMoney } from './values.ts';

export function receipt(total: Money, kind: 'short'): string {
  switch (kind) {
    case 'short':
      return `Total ${formatMoney(total)}`;
    default:
      return assertNever(kind);
  }
}
