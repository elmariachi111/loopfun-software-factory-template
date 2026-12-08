// A/B arms: what the agent works with. All arms are graded against the same, full
// guarded bar; the question is whether having the guardrails during the work helps.

import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';
import { budgets, steps } from '../verify.steps.ts';

export const ARMS = ['guarded', 'bare', 'docs-only'] as const;
export type Arm = (typeof ARMS)[number];

export function isArm(value: string): value is Arm {
  return ARMS.some((arm) => arm === value);
}

/** Agent instructions: kept in docs-only, removed in bare. */
const INSTRUCTIONS = ['AGENTS.md', 'CLAUDE.md', 'docs/rules.md', 'docs/review-checklist.md'];

/** Hooks, custom rules, structural checks and the gate guard: removed in bare and docs-only. */
const FEEDBACK = [
  '.claude',
  'tools/agent-hooks',
  'tools/eslint-rules',
  'tools/gate-guard.ts',
  'tools/gate-guard.test.ts',
  'tools/gate-files.ts',
  'tools/gate-tests',
  'tools/evals',
  '.dependency-cruiser.js',
  'knip.json',
  '.github/CODEOWNERS',
  'docs/breaking-it.md',
];

/** Steps the bare arms keep: the compiler, generic lint, formatting, the existing tests, build. */
const BARE_STEPS = new Set(['typecheck', 'lint', 'format', 'test', 'build', 'e2e']);

const BARE_ESLINT_CONFIG = `// Eval arm without the template's guardrails: generic recommended rules only.
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist', 'coverage', 'reports', '.stryker-tmp', 'playwright-report', 'test-results', '**/__fixtures__']),
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  js.configs.recommended,
  tseslint.configs.recommended,
]);
`;

function bareStepsSource(): string {
  const kept = steps
    .filter((s) => BARE_STEPS.has(s.name))
    .map((s) => (s.name === 'lint' ? { ...s, fix: 'Fix the lint errors above.' } : s));
  return `// Eval arm without the template's guardrails: fewer steps.
export interface Step {
  readonly name: string;
  readonly layer: number;
  readonly phase: number;
  readonly fast: boolean;
  readonly command: string;
  readonly fix: string;
}

export const budgets = ${JSON.stringify(budgets)} as const;

export const steps: readonly Step[] = ${JSON.stringify(kept)};
`;
}

async function writeFormatted(dir: string, path: string, source: string): Promise<void> {
  const file = join(dir, path);
  const config = (await resolveConfig(file)) ?? {};
  writeFileSync(file, await format(source, { ...config, filepath: file }));
}

/** The verify steps an arm's own tree runs (the bare arms drop the template's own gates). */
export function armSteps(arm: Arm): typeof steps {
  return arm === 'guarded' ? steps : steps.filter((s) => BARE_STEPS.has(s.name));
}

export async function applyArm(dir: string, arm: Arm): Promise<void> {
  if (arm === 'guarded') return;
  const remove = arm === 'bare' ? [...INSTRUCTIONS, ...FEEDBACK] : FEEDBACK;
  for (const path of remove) rmSync(join(dir, path), { recursive: true, force: true });
  await writeFormatted(dir, 'eslint.config.js', BARE_ESLINT_CONFIG);
  await writeFormatted(dir, 'tools/verify.steps.ts', bareStepsSource());
}
