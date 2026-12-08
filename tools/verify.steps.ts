// The list of gates `npm run verify` runs. Each layer adds its steps here.
// To remove a layer, delete its steps (see docs/removing-a-layer.md).

export interface Step {
  /** Short id, used with `--only`. */
  readonly name: string;
  /** Guardrail layer this step belongs to (1–7). */
  readonly layer: number;
  /** Steps with the same phase run in parallel; phases run in ascending order. */
  readonly phase: number;
  /** Included in `verify:fast`. */
  readonly fast: boolean;
  readonly command: string;
  /** Printed when the step fails: tells an agent what to do next. */
  readonly fix: string;
}

/**
 * Time budgets per mode, in ms. verify prints the budget next to the actual time,
 * warns above 80 % and fails above 150 %, so slowdowns get fixed instead of accepted.
 */
export const budgets = { fast: 30_000, full: 120_000 } as const;

export const steps: readonly Step[] = [
  {
    name: 'typecheck',
    layer: 1,
    phase: 1,
    fast: true,
    command: 'tsc -b',
    fix: 'Fix the type errors above. Do not add `as` casts, `any` or @ts-expect-error to silence them; the types encode domain rules (see docs/codebase-shape.md).',
  },
  {
    name: 'lint',
    layer: 2,
    phase: 1,
    fast: true,
    command: 'eslint --max-warnings 0 --cache --cache-location node_modules/.cache/eslint/ .',
    fix: 'Each lint message says how to fix it. Run `npm run fix` for auto-fixable ones. Never add eslint-disable to get green; a disable needs a description and is flagged in review.',
  },
  {
    name: 'format',
    layer: 2,
    phase: 1,
    fast: true,
    command: 'prettier --check --log-level warn .',
    fix: 'Run `npm run fix` to format the files listed above.',
  },
  {
    name: 'boundaries',
    layer: 2,
    phase: 1,
    fast: true,
    command: 'depcruise src --config .dependency-cruiser.js --output-type err-long',
    fix: 'Each violation above explains the module rule it breaks and how to restructure the import.',
  },
  {
    name: 'knip',
    layer: 2,
    phase: 1,
    fast: true,
    command: 'knip --no-progress',
    fix: 'Delete the unused files, exports or dependencies listed above (docs/legacy-policy.md). If something is used in a way knip cannot see, add it to knip.json with a comment.',
  },
  {
    name: 'test',
    layer: 3,
    phase: 2,
    fast: true,
    command: 'vitest run --reporter=dot',
    fix: 'A unit, property, golden or integration test failed. Fix the code, not the test, unless the task changes the specified behaviour. Property tests print a seed and a shrunk counterexample (docs/testing.md). Re-run one file: npx vitest run <path>.',
  },
  {
    name: 'build',
    layer: 6,
    phase: 3,
    fast: false,
    command: 'vite build --logLevel warn',
    fix: 'The production build failed. Read the bundler error above; it usually names the file and import.',
  },
  {
    name: 'e2e',
    layer: 3,
    phase: 4,
    fast: false,
    command: 'E2E_SKIP_BUILD=1 playwright test',
    fix: 'An end-to-end test failed in a real browser. The output names a trace file: open it with `npx playwright show-trace <file>`. Accessibility violations come from axe and name the rule to fix.',
  },
];
