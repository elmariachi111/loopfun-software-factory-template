// Tests for the gates themselves: `npm run test:gates`.
//
// A gate that passes vacuously (a glob that matches nothing after a rename, a rule
// switched to "off") is worse than no gate, because everyone trusts the green check.
// For each case in ./cases, this applies a deliberate violation to a throwaway copy of
// the working tree, runs only the targeted gate and asserts that it fails with the
// expected message.
//
// Usage: node tools/gate-tests/run.ts [--only <id>[,<id>]] [--list] [--keep]

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { steps } from '../verify.steps.ts';
import { commitAll, copyWorkingTree, git, removeCopy, resetTo } from '../workspace.ts';
import type { GateCase } from './case.ts';
import { cases } from './cases/index.ts';

const GATE_GUARD = 'gate-guard';

interface GateRun {
  readonly ok: boolean;
  readonly output: string;
}

function runGate(dir: string, base: string, gate: string): GateRun {
  if (gate === GATE_GUARD) {
    commitAll(dir, 'gate case');
    const r = spawnSync(process.execPath, ['tools/gate-guard.ts', '--base', base, '--labels', ''], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
    });
    return { ok: r.status === 0, output: `${r.stdout}${r.stderr}` };
  }
  const report = join(dir, '.verify', 'report.json');
  rmSync(report, { force: true });
  const r = spawnSync(process.execPath, ['tools/verify.ts', '--only', gate, '--quiet'], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
  });
  if (!existsSync(report)) {
    return {
      ok: false,
      output: `verify wrote no report (exit ${String(r.status)}):\n${r.stdout}${r.stderr}`,
    };
  }
  const parsed: unknown = JSON.parse(readFileSync(report, 'utf8'));
  const step = findStep(parsed, gate);
  // A failing step must also make verify exit non-zero and mark the report as failed (layer 6).
  const ok = step?.status === 'passed' && r.status === 0;
  return { ok, output: step?.outputTail ?? `${r.stdout}${r.stderr}` };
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

function main(): number {
  const { values } = parseArgs({
    options: {
      only: { type: 'string' },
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
  if (errors.length > 0) {
    console.error(errors.join('\n'));
    return 2;
  }

  const started = performance.now();
  const dir = copyWorkingTree({ prefix: 'gate-tests-', install: 'link' });
  const base = git(dir, ['rev-parse', 'HEAD']).trim();
  console.log(`gate tests: ${String(selected.length)} cases in ${dir}`);
  let failures = 0;

  try {
    // 1. The clean tree must pass every targeted gate, or a "failure" proves nothing.
    const gates = [...new Set(selected.map((c) => c.expect.gate))];
    for (const gate of gates) {
      const run = runGate(dir, base, gate);
      if (!run.ok) {
        console.log(`✖ baseline: ${gate} fails on the unmodified tree. Fix that first.`);
        console.log(indent(run.output));
        return 1;
      }
    }
    console.log(`✓ baseline passes: ${gates.join(', ')}`);

    // 2. Each violation must make exactly its gate fail, with the expected message.
    for (const c of selected) {
      const caseStarted = performance.now();
      let verdict: string | undefined;
      let output = '';
      try {
        c.apply(dir);
        const run = runGate(dir, base, c.expect.gate);
        output = run.output;
        if (run.ok) {
          verdict = `${c.expect.gate} PASSED: the violation was not caught`;
        } else if (!run.output.includes(c.expect.messageIncludes)) {
          verdict = `${c.expect.gate} failed, but its output does not contain "${c.expect.messageIncludes}"`;
        }
      } catch (error) {
        verdict = `case error: ${error instanceof Error ? error.message : String(error)}`;
      } finally {
        resetTo(dir, base);
      }
      const seconds = ((performance.now() - caseStarted) / 1000).toFixed(1);
      if (verdict === undefined) {
        console.log(`✓ L${String(c.layer)} ${c.id} → ${c.expect.gate} (${seconds}s)`);
      } else {
        failures += 1;
        console.log(`✖ L${String(c.layer)} ${c.id}: ${verdict}`);
        if (output !== '') console.log(indent(output));
      }
    }
  } finally {
    if (values.keep) console.log(`kept ${dir}`);
    else removeCopy(dir);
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

if (import.meta.main) process.exitCode = main();
