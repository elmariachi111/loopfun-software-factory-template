import { replaceOnce, type GateCase } from '../case.ts';

export const testCases: readonly GateCase[] = [
  {
    id: 'wrong-available-actions',
    layer: 3,
    title: 'Let availableActions disagree with what applyAction allows',
    why: 'The model-based test checks availableActions in every state it reaches, not just the examples someone thought of.',
    apply: (dir) => {
      replaceOnce(dir, 'src/orders/transitions.ts', "return ['pay', 'cancel'];", "return ['pay'];");
    },
    // Two properties catch this; either may be reported first, so match the file.
    expect: { gate: 'test', messageIncludes: 'orders.property.test.ts' },
  },
  {
    id: 'changed-receipt',
    layer: 3,
    title: 'Change the receipt text by accident',
    why: 'Golden files pin text output, so a formatting change is a reviewed decision, not a side effect.',
    apply: (dir) => {
      replaceOnce(
        dir,
        'src/orders/receipt.ts',
        '`Customer ${order.customerId}`',
        '`Customer: ${order.customerId}`',
      );
    },
    expect: { gate: 'test', messageIncludes: 'receipt.test.ts' },
  },
];
