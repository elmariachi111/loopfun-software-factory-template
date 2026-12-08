import { describe, expect, test } from 'vitest';
import { applyAction, availableActions, createDraft, TransitionError } from './transitions.ts';
import { customerId, orderId, timestamp } from './values.ts';

const at = timestamp('2026-02-01T10:00:00.000Z');
const emptyDraft = createDraft(orderId('ord_1'), customerId('cus_1'), at);

describe('availableActions', () => {
  test('an empty draft can only be cancelled', () => {
    expect(availableActions(emptyDraft)).toEqual(['cancel']);
  });
});

describe('applyAction', () => {
  test('refuses to place an empty draft and says what is allowed', () => {
    expect(() => applyAction(emptyDraft, { type: 'place' }, at)).toThrow(
      new TransitionError(emptyDraft, 'place'),
    );
    expect(() => applyAction(emptyDraft, { type: 'place' }, at)).toThrow(
      'Allowed actions: cancel.',
    );
  });

  test('cancelling a draft records where it was cancelled from', () => {
    const cancelled = applyAction(emptyDraft, { type: 'cancel', reason: 'out-of-stock' }, at);
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      cancelledFrom: 'draft',
      reason: 'out-of-stock',
      cancelledAt: at,
    });
  });
});
