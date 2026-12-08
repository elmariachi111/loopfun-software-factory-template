import { expect, test } from 'vitest';
import { isBreakingItCurrent } from './docs.ts';

test('docs/breaking-it.md matches the gate test cases (run `npm run docs:breaking-it`)', async () => {
  expect(await isBreakingItCurrent()).toBe(true);
});
