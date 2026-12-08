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
    name: 'unit',
    layer: 3,
    phase: 2,
    fast: true,
    command: 'vitest run --reporter=dot',
    fix: 'A test failed. Fix the code, not the test, unless the task changes the specified behaviour. Re-run one file with: npx vitest run <path>.',
  },
  {
    name: 'build',
    layer: 6,
    phase: 3,
    fast: false,
    command: 'vite build --logLevel warn',
    fix: 'The production build failed. Read the bundler error above; it usually names the file and import.',
  },
];
