import { expect, test } from 'vitest';
import { invariant, InvariantError } from './invariant.ts';

test('a violated invariant throws an InvariantError that names it', () => {
  expect(() => {
    invariant(false, 'totals are never negative');
  }).toThrow(new InvariantError('Invariant violated: totals are never negative'));
});

test('a holding invariant does nothing', () => {
  expect(() => {
    invariant(true, 'totals are never negative');
  }).not.toThrow();
});
