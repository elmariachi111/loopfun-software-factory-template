import { replaceOnce, writeFile, type GateCase } from '../case.ts';

export const typeCases: readonly GateCase[] = [
  {
    id: 'ship-a-placed-order',
    layer: 1,
    title: 'Ship an order that has not been paid',
    why: 'Transitions are typed by their source state, so an illegal transition is a compile error instead of a runtime bug.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/orders/gate-case.ts',
        [
          "import type { PlacedOrder } from './order.ts';",
          "import { ship } from './transitions.ts';",
          "import type { Timestamp } from './values.ts';",
          '',
          'export const shipUnpaid = (order: PlacedOrder, at: Timestamp) => ship(order, at);',
          '',
        ].join('\n'),
      );
    },
    expect: { gate: 'typecheck', messageIncludes: "parameter of type 'PaidOrder'" },
  },
  {
    id: 'unbranded-money',
    layer: 1,
    title: 'Pass a plain number where Money is expected',
    why: 'Branded values can only come from smart constructors, so unchecked numbers (euros instead of cents, negatives) cannot slip in.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/orders/gate-case.ts',
        "import { formatMoney } from './values.ts';\n\nexport const price = formatMoney(19.99);\n",
      );
    },
    expect: { gate: 'typecheck', messageIncludes: "parameter of type 'Money'" },
  },
  {
    id: 'unhandled-order-status',
    layer: 1,
    title: 'Forget a case in a switch over order status',
    why: 'Exhaustive switches end in assertNever, so adding a state forces every switch to handle it.',
    apply: (dir) => {
      replaceOnce(
        dir,
        'src/orders/receipt.ts',
        "    case 'shipped':\n      return `Status: shipped at ${order.shippedAt}`;\n",
        '',
      );
    },
    expect: { gate: 'typecheck', messageIncludes: "parameter of type 'never'" },
  },
];
