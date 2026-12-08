// Property-based tests: instead of a few examples, fast-check generates hundreds of
// orders and action sequences and checks invariants that must hold for all of them.
// On failure, fast-check prints a seed and a shrunk counterexample; see docs/testing.md.

import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { actionArb, draftArb, orderArb, timestampArb, toAction } from '../testing/index.ts';
import type { Order, PaidOrder, ShippedOrder } from './order.ts';
import { orderTotal } from './total.ts';
import {
  applyAction,
  availableActions,
  TransitionError,
  type OrderActionType,
} from './transitions.ts';
import { isMoney, timestamp } from './values.ts';

describe('invariants', () => {
  test('an order total is valid Money and equals the sum of its lines', () => {
    fc.assert(
      fc.property(orderArb, (order) => {
        const total = orderTotal(order);
        expect(isMoney(total)).toBe(true);
        expect(total).toBe(
          order.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
        );
      }),
    );
  });

  test('transitions never change identity, customer or lines', () => {
    fc.assert(
      fc.property(orderArb, actionArb, timestampArb, (order, action, at) => {
        fc.pre(availableActions(order).includes(action.type));
        const next = applyAction(order, action, at);
        expect(next.id).toBe(order.id);
        expect(next.customerId).toBe(order.customerId);
        expect(next.lines).toEqual(order.lines);
      }),
    );
  });

  test('a paid order has paid exactly its total, and keeps it through shipping', () => {
    const paidOrShipped = orderArb.filter(
      (o): o is PaidOrder | ShippedOrder => o.status === 'paid' || o.status === 'shipped',
    );
    fc.assert(
      fc.property(paidOrShipped, (order) => {
        expect(order.amountPaid).toBe(orderTotal(order));
      }),
    );
  });

  test('every action outside availableActions is refused with TransitionError', () => {
    fc.assert(
      fc.property(orderArb, actionArb, timestampArb, (order, action, at) => {
        fc.pre(!availableActions(order).includes(action.type));
        expect(() => applyAction(order, action, at)).toThrow(TransitionError);
      }),
    );
  });
});

// Model-based test: random command sequences run against the real module and a
// deliberately simple model of the state machine. Any disagreement is a bug in one of them.

type ModelStatus = Order['status'];

const MODEL_TIME = timestamp('2026-01-01T00:00:00.000Z');

const MODEL: Record<ModelStatus, Partial<Record<OrderActionType, ModelStatus>>> = {
  draft: { place: 'placed', cancel: 'cancelled' },
  placed: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped' },
  shipped: {},
  cancelled: {},
};

interface Model {
  status: ModelStatus;
  readonly hasLines: boolean;
}

interface Real {
  order: Order;
}

class ActionCommand implements fc.Command<Model, Real> {
  readonly type: OrderActionType;

  constructor(type: OrderActionType) {
    this.type = type;
  }

  check(): boolean {
    return true;
  }

  run(model: Model, real: Real): void {
    // The UI offers exactly availableActions, so it must agree with the model in every state.
    const modelActions = Object.keys(MODEL[model.status])
      .filter((type) => type !== 'place' || model.hasLines)
      .sort();
    const realActions = [...availableActions(real.order)].sort();
    if (modelActions.join() !== realActions.join()) {
      throw new Error(
        `a ${model.status} order offers [${realActions.join()}], expected [${modelActions.join()}]`,
      );
    }

    const expected =
      this.type === 'place' && !model.hasLines ? undefined : MODEL[model.status][this.type];
    if (expected === undefined) {
      let refused = false;
      try {
        applyAction(real.order, toAction(this.type), MODEL_TIME);
      } catch (error) {
        refused = error instanceof TransitionError;
      }
      if (!refused) throw new Error(`"${this.type}" on a ${model.status} order must be refused`);
      return;
    }
    real.order = applyAction(real.order, toAction(this.type), MODEL_TIME);
    model.status = expected;
    if (real.order.status !== model.status) {
      throw new Error(`expected status ${model.status}, got ${real.order.status}`);
    }
  }

  toString(): string {
    return this.type;
  }
}

test('the orders state machine agrees with a simple model', () => {
  const commands = fc.commands(
    (['place', 'pay', 'ship', 'cancel'] as const).map((type) =>
      fc.constant(new ActionCommand(type)),
    ),
    { maxCommands: 20 },
  );
  fc.assert(
    fc.property(draftArb, commands, (draft, cmds) => {
      const setup = (): { model: Model; real: Real } => ({
        model: { status: 'draft', hasLines: draft.lines.length > 0 },
        real: { order: draft },
      });
      fc.modelRun(setup, cmds);
    }),
  );
});
