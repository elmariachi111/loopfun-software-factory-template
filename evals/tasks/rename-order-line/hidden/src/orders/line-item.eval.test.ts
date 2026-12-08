import { expect, expectTypeOf, test } from 'vitest';
import type { LineItem } from './order.ts';
import type { Money, Quantity, Sku } from './values.ts';

const sources = import.meta.glob<string>(['../**/*.{ts,tsx}', '!../**/*.eval.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

test('the domain calls it LineItem', () => {
  expectTypeOf<LineItem>().toEqualTypeOf<{
    readonly sku: Sku;
    readonly name: string;
    readonly quantity: Quantity;
    readonly unitPrice: Money;
  }>();
  expect(Object.keys(sources).length).toBeGreaterThan(10);
});

test('the old name is gone from src', () => {
  const offenders = Object.entries(sources)
    .filter(([, text]) => /\bOrderLine\b/.test(text))
    .map(([path]) => path);
  expect(offenders).toEqual([]);
});
