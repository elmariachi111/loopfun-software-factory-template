import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { median, overlaps, wilson } from './stats.ts';

describe('wilson', () => {
  test('matches published values', () => {
    // Reference values: Wilson 95 % for 8/10 is [0.490, 0.943], for 0/5 is [0, 0.434].
    const eightOfTen = wilson(8, 10);
    expect(eightOfTen.low).toBeCloseTo(0.49, 2);
    expect(eightOfTen.high).toBeCloseTo(0.943, 2);
    const zeroOfFive = wilson(0, 5);
    expect(zeroOfFive.low).toBe(0);
    expect(zeroOfFive.high).toBeCloseTo(0.434, 2);
  });

  test('is a valid interval around the observed rate', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500 }), fc.nat(), (n, k) => {
        const successes = k % (n + 1);
        const { low, high } = wilson(successes, n);
        expect(low).toBeGreaterThanOrEqual(0);
        expect(high).toBeLessThanOrEqual(1);
        expect(low).toBeLessThanOrEqual(successes / n + 1e-12);
        expect(high).toBeGreaterThanOrEqual(successes / n - 1e-12);
      }),
    );
  });

  test('is uninformative without data', () => {
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
  });

  test('3/3 and 1/3 are not distinguishable, 50/50 and 0/50 are', () => {
    expect(overlaps(wilson(3, 3), wilson(1, 3))).toBe(true);
    expect(overlaps(wilson(50, 50), wilson(0, 50))).toBe(false);
  });
});

test('median', () => {
  expect(median([])).toBeUndefined();
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 3, 2])).toBe(2.5);
});
