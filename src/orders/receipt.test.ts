// Golden tests: the receipt text for each order state is pinned in __golden__/*.txt.
// Update them only when a task asks for a different receipt: npm run test:update-golden
// (then review the diff; the gate guard flags golden changes in pull requests).

import { expect, test } from 'vitest';
import type { Order } from './order.ts';
import { formatReceipt } from './receipt.ts';
import { addLine, applyAction, createDraft } from './transitions.ts';
import { customerId, money, orderId, quantity, sku, timestamp } from './values.ts';

const t = (iso: string) => timestamp(iso);

const draft = addLine(
  addLine(createDraft(orderId('ord_42'), customerId('cus_7'), t('2026-03-01T09:00:00.000Z')), {
    sku: sku('MUG-BLUE'),
    name: 'Blue mug',
    quantity: quantity(2),
    unitPrice: money(1250),
  }),
  { sku: sku('TEA-EARL'), name: 'Earl Grey, 250 g', quantity: quantity(1), unitPrice: money(899) },
);

const placed = applyAction(draft, { type: 'place' }, t('2026-03-01T09:05:00.000Z'));
const paid = applyAction(placed, { type: 'pay' }, t('2026-03-01T09:10:00.000Z'));
const shipped = applyAction(paid, { type: 'ship' }, t('2026-03-02T14:00:00.000Z'));
const cancelled = applyAction(
  placed,
  { type: 'cancel', reason: 'out-of-stock' },
  t('2026-03-01T11:00:00.000Z'),
);
const empty = createDraft(orderId('ord_43'), customerId('cus_7'), t('2026-03-01T09:00:00.000Z'));

const cases: [string, Order][] = [
  ['draft', draft],
  ['empty-draft', empty],
  ['placed', placed],
  ['paid', paid],
  ['shipped', shipped],
  ['cancelled', cancelled],
];

test.each(cases)('receipt for a %s order', async (name, order) => {
  await expect(formatReceipt(order)).toMatchFileSnapshot(`__golden__/receipt-${name}.txt`);
});
