import { appendToFile, writeFile, type GateCase } from '../case.ts';

export const staticCases: readonly GateCase[] = [
  {
    id: 'fetch-outside-api',
    layer: 2,
    title: 'Call fetch from a UI component',
    why: 'Only src/api touches the network and parses responses; raw fetch elsewhere lets unvalidated data into the app.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/ui/gate-case.ts',
        "export async function loadOrders(): Promise<unknown> {\n  const response = await fetch('/api/orders');\n  return response.json();\n}\n",
      );
    },
    expect: { gate: 'lint', messageIncludes: 'local/no-raw-fetch' },
  },
  {
    id: 'zod-outside-api',
    layer: 2,
    title: 'Parse data with Zod outside src/api',
    why: 'Parsing happens once, at the boundary; schemas scattered through the app drift from the domain types.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/ui/gate-case.ts',
        "import { z } from 'zod';\n\nexport const orderId = z.string();\n",
      );
    },
    expect: { gate: 'lint', messageIncludes: 'no-restricted-imports' },
  },
  {
    id: 'clock-in-domain',
    layer: 2,
    title: 'Read the clock inside the domain',
    why: 'The domain is deterministic (time is passed in), which is what makes property and golden tests reproducible.',
    apply: (dir) => {
      writeFile(dir, 'src/orders/gate-case.ts', 'export const now = (): number => Date.now();\n');
    },
    expect: { gate: 'lint', messageIncludes: 'no-restricted-syntax' },
  },
  {
    id: 'undescribed-eslint-disable',
    layer: 2,
    title: 'Silence a lint rule without saying why',
    why: 'Every disable needs a description, so silencing a rule is a visible, reviewable decision.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/shared/gate-case.ts',
        [
          '// eslint-disable-next-line @typescript-eslint/no-explicit-any',
          'export const anything: any = 1;',
          '',
        ].join('\n'),
      );
    },
    expect: { gate: 'lint', messageIncludes: 'require-description' },
  },
  {
    id: 'skipped-test',
    layer: 2,
    title: 'Commit a skipped test',
    why: 'A skipped test passes forever; agents skip failing tests to get green.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/shared/gate-case.test.ts',
        "import { expect, test } from 'vitest';\n\ntest.skip('fails', () => {\n  expect(1).toBe(2);\n});\n",
      );
    },
    expect: { gate: 'lint', messageIncludes: 'no-disabled-tests' },
  },
  {
    id: 'unformatted-code',
    layer: 2,
    title: 'Commit unformatted code',
    why: 'Formatting is never a review topic: Prettier decides and diffs stay small.',
    apply: (dir) => {
      writeFile(dir, 'src/shared/gate-case.ts', 'export const answer   =   42\n');
    },
    expect: { gate: 'format', messageIncludes: 'src/shared/gate-case.ts' },
  },
  {
    id: 'deep-import',
    layer: 2,
    title: "Import another module's internals",
    why: "A module's index.ts is its only public surface; deep imports couple modules to each other's internals.",
    apply: (dir) => {
      writeFile(
        dir,
        'src/ui/gate-case.ts',
        "import { ship } from '../orders/transitions.ts';\n\nexport const shipOrder = ship;\n",
      );
    },
    expect: { gate: 'boundaries', messageIncludes: 'no-deep-imports' },
  },
  {
    id: 'react-in-domain',
    layer: 2,
    title: 'Import React into the domain',
    why: 'The domain is plain TypeScript, so it can be tested, reused and reasoned about without a framework.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/orders/gate-case.ts',
        "import { useState } from 'react';\n\nexport const useOrder = useState;\n",
      );
    },
    expect: { gate: 'boundaries', messageIncludes: 'domain-has-no-packages' },
  },
  {
    id: 'unused-export',
    layer: 2,
    title: 'Leave an unused export behind',
    why: 'Dead code misleads agents, who copy what they find; knip makes "replace, then delete" enforceable.',
    apply: (dir) => {
      appendToFile(dir, 'src/orders/values.ts', '\nexport const unusedGateCase = 1;\n');
    },
    expect: { gate: 'knip', messageIncludes: 'unusedGateCase' },
  },
];
