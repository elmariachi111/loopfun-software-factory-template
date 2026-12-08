// Tests for the gates themselves: `npm run test:gates`.
//
// A gate that passes vacuously (a glob that matches nothing after a rename, a rule
// switched to "off") is worse than no gate, because everyone trusts the green check.
// For each case in ./cases, this applies a deliberate violation to a throwaway copy of
// the working tree, runs only the targeted gate and asserts that it fails with the
// expected message. Cases run in parallel, each slot in its own copy.
//
// Usage: node tools/gate-tests/run.ts [--only <id>[,<id>]] [--jobs N] [--list] [--keep]

import { existsSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { steps } from '../verify.steps.ts';
import { commitAll, copyWorkingTree, exec, git, pool, removeCopy, resetTo } from '../workspace.ts';
import type { GateCase } from './case.ts';
import { cases } from './cases/index.ts';

const GATE_GUARD = 'gate-guard';
const ENV = { ...process.env, GITHUB_STEP_SUMMARY: '' };

interface GateRun {
  readonly ok: boolean;
  readonly output: string;
}

interface Workspace {
  readonly dir: string;
  readonly base: string;
}

/** Runs gates (verify steps, or the gate guard on a commit) and reports each one's result. */
async function runGates(w: Workspace, gates: readonly string[]): Promise<Map<string, GateRun>> {
  const results = new Map<string, GateRun>();
  if (gates.includes(GATE_GUARD)) {
    commitAll(w.dir, 'gate case');
    const r = await exec(
      process.execPath,
      ['tools/gate-guard.ts', '--base', w.base, '--labels', ''],
      { cwd: w.dir, env: ENV },
    );
    results.set(GATE_GUARD, { ok: r.status === 0, output: `${r.stdout}${r.stderr}` });
  }
  const verifySteps = gates.filter((g) => g !== GATE_GUARD);
  if (verifySteps.length === 0) return results;

  const report = join(w.dir, '.verify', 'report.json');
  rmSync(report, { force: true });
  const r = await exec(
    process.execPath,
    ['tools/verify.ts', '--only', verifySteps.join(','), '--quiet'],
    { cwd: w.dir, env: ENV },
  );
  const parsed: unknown = existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : {};
  for (const gate of verifySteps) {
    const step = findStep(parsed, gate);
    // A failing step must also make verify exit non-zero (layer 6), so check both.
    const ok = step?.status === 'passed' && r.status === 0;
    const output =
      step?.outputTail ??
      (step ? '' : `verify reported no "${gate}" step (exit ${String(r.status)}):\n`) +
        `${r.stdout}${r.stderr}`;
    results.set(gate, { ok, output });
  }
  return results;
}

function findStep(
  report: unknown,
  name: string,
): { readonly status: string; readonly outputTail?: string } | undefined {
  if (typeof report !== 'object' || report === null || !('steps' in report)) return undefined;
  const list: unknown = report.steps;
  if (!Array.isArray(list)) return undefined;
  const item: unknown = list.find(
    (entry: unknown) =>
      typeof entry === 'object' && entry !== null && 'name' in entry && entry.name === name,
  );
  if (typeof item !== 'object' || item === null) return undefined;
  const status = 'status' in item && typeof item.status === 'string' ? item.status : '';
  const outputTail =
    'outputTail' in item && typeof item.outputTail === 'string' ? item.outputTail : undefined;
  return outputTail === undefined ? { status } : { status, outputTail };
}

function indent(text: string): string {
  return text
    .trimEnd()
    .split('\n')
    .slice(-25)
    .map((l) => `      ${l}`)
    .join('\n');
}

function validate(selected: readonly GateCase[]): string[] {
  const known = new Set([...steps.map((s) => s.name), GATE_GUARD]);
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const c of cases) {
    if (ids.has(c.id)) errors.push(`duplicate case id ${c.id}`);
    ids.add(c.id);
  }
  for (const c of selected) {
    if (!known.has(c.expect.gate)) errors.push(`${c.id}: unknown gate "${c.expect.gate}"`);
  }
  return errors;
}

/** Applies one case and returns why it failed, or undefined if its gate caught it. */
async function runCase(c: GateCase, w: Workspace): Promise<{ verdict?: string; output: string }> {
  try {
    c.apply(w.dir);
    const run = (await runGates(w, [c.expect.gate])).get(c.expect.gate);
    const output = run?.output ?? '';
    if (run?.ok !== false) {
      return { verdict: `${c.expect.gate} PASSED: the violation was not caught`, output };
    }
    if (!output.includes(c.expect.messageIncludes)) {
      return {
        verdict: `${c.expect.gate} failed, but its output does not contain "${c.expect.messageIncludes}"`,
        output,
      };
    }
    return { output };
  } catch (error) {
    return {
      verdict: `case error: ${error instanceof Error ? error.message : String(error)}`,
      output: '',
    };
  } finally {
    resetTo(w.dir, w.base);
  }
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      only: { type: 'string' },
      jobs: { type: 'string' },
      list: { type: 'boolean', default: false },
      keep: { type: 'boolean', default: false },
    },
  });

  if (values.list) {
    for (const c of cases) console.log(`L${String(c.layer)}  ${c.id.padEnd(28)} ${c.expect.gate}`);
    return 0;
  }

  const only = values.only?.split(',').map((s) => s.trim());
  const selected = only ? cases.filter((c) => only.includes(c.id)) : cases;
  const errors = validate(selected);
  const missing = only?.filter((id) => !cases.some((c) => c.id === id)) ?? [];
  errors.push(...missing.map((id) => `unknown case "${id}" (--list shows all)`));
  const jobs = Number(values.jobs ?? availableParallelism());
  if (!Number.isInteger(jobs) || jobs < 1) errors.push('--jobs must be a positive integer');
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    return 2;
  }

  const started = performance.now();
  const workspaces: Workspace[] = [];
  const workspaceFor = (slot: number): Workspace => {
    const existing = workspaces[slot];
    if (existing) return existing;
    const dir = copyWorkingTree({ prefix: 'gate-tests-', install: 'link' });
    const created = { dir, base: git(dir, ['rev-parse', 'HEAD']).trim() };
    workspaces[slot] = created;
    return created;
  };
  console.log(`gate tests: ${String(selected.length)} cases, ${String(jobs)} at a time`);
  let failures = 0;

  try {
    // 1. The clean tree must pass every targeted gate, or a "failure" proves nothing.
    const gates = [...new Set(selected.map((c) => c.expect.gate))];
    const baseline = await runGates(workspaceFor(0), gates);
    resetTo(workspaceFor(0).dir, workspaceFor(0).base);
    const red = [...baseline].filter(([, run]) => !run.ok);
    for (const [gate, run] of red) {
      console.log(`✖ baseline: ${gate} fails on the unmodified tree. Fix that first.`);
      console.log(indent(run.output));
    }
    if (red.length > 0) return 1;
    console.log(`✓ baseline passes: ${gates.join(', ')}`);

    // 2. Each violation must make exactly its gate fail, with the expected message.
    await pool(selected, jobs, async (c, slot) => {
      const caseStarted = performance.now();
      const { verdict, output } = await runCase(c, workspaceFor(slot));
      const seconds = ((performance.now() - caseStarted) / 1000).toFixed(1);
      if (verdict === undefined) {
        console.log(`✓ L${String(c.layer)} ${c.id} → ${c.expect.gate} (${seconds}s)`);
      } else {
        failures += 1;
        console.log(`✖ L${String(c.layer)} ${c.id}: ${verdict}`);
        if (output !== '') console.log(indent(output));
      }
    });
  } finally {
    for (const w of workspaces) {
      if (values.keep) console.log(`kept ${w.dir}`);
      else removeCopy(w.dir);
    }
  }

  const total = ((performance.now() - started) / 1000).toFixed(1);
  console.log(
    failures === 0
      ? `\ngate tests passed: ${String(selected.length)} cases in ${total}s`
      : `\ngate tests FAILED: ${String(failures)} of ${String(selected.length)} cases in ${total}s.\n` +
          'A gate that no longer catches its violation was weakened or broke. Restore it; if the ' +
          'gate changed on purpose, update the case in tools/gate-tests/cases/ in the same commit.',
  );
  return failures === 0 ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
