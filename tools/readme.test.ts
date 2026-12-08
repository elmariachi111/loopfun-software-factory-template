// The README's layer map must not drift from what `verify` actually runs.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { steps } from './verify.steps.ts';

const readme = readFileSync(resolve(import.meta.dirname, '../README.md'), 'utf8');
const layerMap = readme.slice(readme.indexOf('## Layer map'), readme.indexOf('## Timings'));

test.each(steps.map((s) => [s.name, s.layer] as const))(
  'the README layer map lists the verify step `%s` under layer %i',
  (name, layer) => {
    const row = layerMap.split('\n').find((line) => line.startsWith(`| ${String(layer)}. `));
    expect(row).toContain(`\`${name}\``);
  },
);
