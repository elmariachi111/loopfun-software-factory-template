import { replaceOnce, type GateCase } from '../case.ts';

export const testCases: readonly GateCase[] = [
  {
    id: 'wrong-available-actions',
    layer: 3,
    title: 'Let availableActions disagree with what applyAction allows',
    why: 'Property tests check the rule over generated orders, not over the few examples someone thought of.',
    apply: (dir) => {
      replaceOnce(dir, 'src/orders/transitions.ts', "return ['pay', 'cancel'];", "return ['pay'];");
    },
    expect: {
      gate: 'test',
      messageIncludes: 'every action outside availableActions is refused',
    },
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
