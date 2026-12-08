// One entry point for every gate: `npm run verify` (all) or `npm run verify:fast` (no e2e).
// Steps in the same phase run in parallel; phases run in order. Every run writes a
// machine-readable report to .verify/report.json for agents, gate tests and evals.
//
// Usage: node tools/verify.ts [--fast] [--only <step>[,<step>]] [--bail] [--list] [--quiet]

import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { budgets, steps, type Step } from './verify.steps.ts';

type Status = 'passed' | 'failed' | 'skipped';

interface StepResult {
  readonly name: string;
  readonly layer: number;
  readonly status: Status;
  readonly durationMs: number;
  readonly command: string;
  readonly fix: string;
  /** Last lines of combined output, only for failed steps. */
  readonly outputTail?: string;
}

const ROOT = resolve(import.meta.dirname, '..');
const REPORT_DIR = join(ROOT, '.verify');
const OUTPUT_TAIL_LINES = 60;

function runStep(step: Step): Promise<{ ok: boolean; output: string; durationMs: number }> {
  const started = performance.now();
  return new Promise((done) => {
    const child = spawn(step.command, {
      cwd: ROOT,
      shell: true,
      env: {
        ...process.env,
        PATH: `${join(ROOT, 'node_modules', '.bin')}${delimiter}${process.env['PATH'] ?? ''}`,
        FORCE_COLOR: '0',
        NO_COLOR: '1',
      },
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('close', (code) => {
      done({ ok: code === 0, output, durationMs: Math.round(performance.now() - started) });
    });
  });
}

function tail(text: string, lines: number): string {
  return text.trimEnd().split('\n').slice(-lines).join('\n');
}

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

function printTable(results: readonly StepResult[]): void {
  const nameWidth = Math.max(4, ...results.map((r) => r.name.length));
  for (const r of results) {
    const status = r.status === 'passed' ? 'ok  ' : r.status === 'failed' ? 'FAIL' : 'skip';
    const duration = r.status === 'skipped' ? '-' : formatSeconds(r.durationMs);
    console.log(`  ${status}  ${r.name.padEnd(nameWidth)}  L${r.layer}  ${duration}`);
  }
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      fast: { type: 'boolean', default: false },
      only: { type: 'string' },
      bail: { type: 'boolean', default: false },
      list: { type: 'boolean', default: false },
      quiet: { type: 'boolean', default: false },
    },
  });

  if (values.list) {
    for (const s of steps) {
      console.log(`${s.name.padEnd(14)} L${s.layer} ${s.fast ? 'fast' : 'full'}  ${s.command}`);
    }
    return 0;
  }

  const only = values.only?.split(',').map((s) => s.trim());
  const unknown = only?.filter((name) => !steps.some((s) => s.name === name)) ?? [];
  if (unknown.length > 0) {
    console.error(`Unknown step(s): ${unknown.join(', ')}. Run with --list to see all steps.`);
    return 2;
  }

  const selected = (s: Step) => (only ? only.includes(s.name) : !values.fast || s.fast);
  const mode = only ? `only ${only.join(',')}` : values.fast ? 'fast' : 'full';
  const started = performance.now();
  const results: StepResult[] = [];
  let bailed = false;

  const phases = [...new Set(steps.map((s) => s.phase))].sort((a, b) => a - b);
  for (const phase of phases) {
    const phaseSteps = steps.filter((s) => s.phase === phase);
    const runnable = phaseSteps.filter((s) => selected(s) && !bailed);
    if (!values.quiet && runnable.length > 0) {
      console.log(`▶ ${runnable.map((s) => s.name).join(', ')}`);
    }
    const outcomes = await Promise.all(runnable.map(async (s) => ({ s, r: await runStep(s) })));
    for (const s of phaseSteps) {
      const outcome = outcomes.find((o) => o.s === s);
      if (!outcome) {
        if (selected(s)) results.push(skipped(s));
        continue;
      }
      const { r } = outcome;
      results.push({
        name: s.name,
        layer: s.layer,
        status: r.ok ? 'passed' : 'failed',
        durationMs: r.durationMs,
        command: s.command,
        fix: s.fix,
        ...(r.ok ? {} : { outputTail: tail(r.output, OUTPUT_TAIL_LINES) }),
      });
      if (!r.ok && values.bail) bailed = true;
    }
  }

  const durationMs = Math.round(performance.now() - started);
  const budgetMs = only ? undefined : values.fast ? budgets.fast : budgets.full;
  if (budgetMs !== undefined && durationMs > budgetMs * 1.5) {
    results.push({
      name: 'budget',
      layer: 6,
      status: 'failed',
      durationMs,
      command: `verify --${mode}`,
      fix: `verify (${mode}) took ${formatSeconds(durationMs)}, more than 150 % of its ${formatSeconds(budgetMs)} budget. Find the slow step in the table and make it faster (narrow its scope, use caches) instead of raising the budget.`,
      outputTail: `verify (${mode}) took ${formatSeconds(durationMs)}; budget ${formatSeconds(budgetMs)}`,
    });
  }
  const failed = results.filter((r) => r.status === 'failed');

  for (const r of failed) {
    console.log(`\n✖ ${r.name} failed (${r.command})\n`);
    console.log(r.outputTail);
    console.log(`\n→ How to fix: ${r.fix}`);
    console.log(`→ Re-run just this step: npm run verify -- --only ${r.name}`);
  }

  const budgetNote =
    budgetMs === undefined
      ? ''
      : ` (budget ${formatSeconds(budgetMs)}${durationMs > budgetMs * 0.8 ? ', WARNING: above 80 %' : ''})`;
  console.log(
    `\nverify (${mode}) ${failed.length === 0 ? 'passed' : 'FAILED'} in ${formatSeconds(durationMs)}${budgetNote}`,
  );
  printTable(results);

  const report = {
    ok: failed.length === 0,
    mode,
    startedAt: new Date(Date.now() - durationMs).toISOString(),
    durationMs,
    steps: results,
  };
  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(join(REPORT_DIR, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  appendFileSync(
    join(REPORT_DIR, 'history.jsonl'),
    `${JSON.stringify({ at: report.startedAt, mode, ok: report.ok, durationMs, failed: failed.map((r) => r.name) })}\n`,
  );

  const summaryFile = process.env['GITHUB_STEP_SUMMARY'];
  if (summaryFile)
    appendFileSync(summaryFile, markdownSummary(mode, durationMs, budgetMs, results));

  if (failed.length > 0) {
    console.log(
      `\nNever weaken a gate to get green: fix the code, or stop and explain why the gate is wrong.`,
    );
  }
  return failed.length === 0 ? 0 : 1;
}

function markdownSummary(
  mode: string,
  durationMs: number,
  budgetMs: number | undefined,
  results: readonly StepResult[],
): string {
  const icon = { passed: '✅', failed: '❌', skipped: '⏭️' } as const;
  const rows = results.map(
    (r) => `| ${icon[r.status]} | \`${r.name}\` | L${r.layer} | ${formatSeconds(r.durationMs)} |`,
  );
  const budget = budgetMs === undefined ? '' : ` of ${formatSeconds(budgetMs)} budget`;
  return [
    `### verify (${mode}): ${formatSeconds(durationMs)}${budget}`,
    '',
    '| | Step | Layer | Time |',
    '|---|---|---|---|',
    ...rows,
    '',
  ].join('\n');
}

function skipped(s: Step): StepResult {
  return {
    name: s.name,
    layer: s.layer,
    status: 'skipped',
    durationMs: 0,
    command: s.command,
    fix: s.fix,
  };
}

process.exitCode = await main();
