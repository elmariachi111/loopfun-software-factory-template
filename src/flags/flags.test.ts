import { afterEach, expect, test } from 'vitest';
import { isEnabled, setFlags } from './flags.ts';

afterEach(async () => {
  await setFlags({});
});

test('a flag has its default until something overrides it', () => {
  expect(isEnabled('order-receipts')).toBe(true);
});

test('setFlags overrides a flag, and the next call restores the default', async () => {
  await setFlags({ 'order-receipts': false });
  expect(isEnabled('order-receipts')).toBe(false);
  await setFlags({});
  expect(isEnabled('order-receipts')).toBe(true);
});
