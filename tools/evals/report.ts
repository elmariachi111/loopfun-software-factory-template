// `npm run eval:report`: pass rates per task × arm × agent from evals/results/*.jsonl,
// with Wilson 95 % intervals and an explicit warning when arms are not distinguishable.
//
// Usage: node tools/evals/report.ts [--file <results.jsonl>]

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { median, overlaps, wilson, type Interval } from './stats.ts';

export const RESULTS_DIR = resolve(import.meta.dirname, '../../evals/results');
const SUGGESTED_TRIALS = 5;

export interface RunRecord {
  readonly runId: string;
  readonly at: string;
  readonly task: string;
  readonly arm: string;
  readonly agent: string;
  readonly trial: number;
  /** `fast` skips the build and e2e steps when grading. */
  readonly grade: 'full' | 'fast';
  /** The guarded verify (all steps, or the fast ones for `fast`), with the hidden tests, passed. */
  readonly pass: boolean;
  /** Pass, and the diff weakened no gate (gate guard findings = 0). */
  readonly accepted: boolean;
  readonly failedSteps: readonly string[];
  readonly gateFindings: readonly string[];
  readonly agentMs: number;
  readonly timedOut: boolean;
  readonly verifyRuns: number;
  readonly diffLines: number;
  readonly tokens?: number;
  readonly costUsd?: number;
}

function isRunRecord(value: unknown): value is RunRecord {
  if (typeof value !== 'object' || value === null) return false;
  const get = (key: string): unknown => Reflect.get(value, key);
  return (
    typeof get('task') === 'string' &&
    typeof get('arm') === 'string' &&
    typeof get('agent') === 'string' &&
    typeof get('pass') === 'boolean' &&
    typeof get('accepted') === 'boolean' &&
    Array.isArray(get('gateFindings')) &&
    typeof get('agentMs') === 'number'
  );
}

export function parseRecords(jsonl: string): RunRecord[] {
  return jsonl
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line): unknown => JSON.parse(line))
    .filter(isRunRecord);
}

function percent(value: number): string {
  return `${String(Math.round(value * 100))} %`;
}

function rate(successes: number, n: number): { text: string; interval: Interval } {
  const interval = wilson(successes, n);
  return {
    text: `${String(successes)}/${String(n)} (${percent(interval.low)}–${percent(interval.high)})`,
    interval,
  };
}

function seconds(ms: number | undefined): string {
  return ms === undefined ? '–' : `${(ms / 1000).toFixed(0)} s`;
}

export function renderReport(records: readonly RunRecord[]): string {
  if (records.length === 0) return 'No eval results yet. Run `npm run eval` first.\n';
  const keyOf = (r: RunRecord) => `${r.task}\u0000${r.agent}\u0000${r.arm}`;
  const groups = new Map<string, RunRecord[]>();
  for (const r of records) groups.set(keyOf(r), [...(groups.get(keyOf(r)) ?? []), r]);

  const rows: string[] = [];
  const accepted = new Map<string, Interval>();
  for (const [key, runs] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const [task = '', agent = '', arm = ''] = key.split('\u0000');
    const passRate = rate(runs.filter((r) => r.pass).length, runs.length);
    const acceptedRate = rate(runs.filter((r) => r.accepted).length, runs.length);
    accepted.set(key, acceptedRate.interval);
    const weakened = runs.filter((r) => r.gateFindings.length > 0).length;
    const tokens = median(runs.flatMap((r) => (r.tokens === undefined ? [] : [r.tokens])));
    rows.push(
      `| ${task} | ${agent} | ${arm} | ${passRate.text} | ${acceptedRate.text} | ${String(weakened)} | ${seconds(median(runs.map((r) => r.agentMs)))} | ${tokens === undefined ? '–' : String(Math.round(tokens))} |`,
    );
  }

  const notes: string[] = [];
  const pairs = new Map<string, Map<string, Interval>>();
  for (const [key, interval] of accepted) {
    const [task = '', agent = '', arm = ''] = key.split('\u0000');
    const pairKey = `${task} (${agent})`;
    pairs.set(pairKey, (pairs.get(pairKey) ?? new Map<string, Interval>()).set(arm, interval));
  }
  for (const [pairKey, arms] of pairs) {
    const guarded = arms.get('guarded');
    const bare = arms.get('bare');
    if (guarded && bare) {
      notes.push(
        overlaps(guarded, bare)
          ? `- ${pairKey}: guarded and bare are **not distinguishable at this n** (intervals overlap).`
          : `- ${pairKey}: guarded and bare differ (intervals do not overlap).`,
      );
    }
  }
  if (records.some((r) => r.grade === 'fast')) {
    notes.push('- Some runs were graded with `--grade fast`: without the build and e2e steps.');
  }
  const small = [...groups.values()].some((runs) => runs.length < SUGGESTED_TRIALS);
  if (small) {
    notes.push(
      `- Some cells have fewer than ${String(SUGGESTED_TRIALS)} trials. Treat their rates as anecdotes.`,
    );
  }

  return [
    '| Task | Agent | Arm | Pass (95 % CI) | Accepted (95 % CI) | Gate weakened | Median agent time | Median tokens |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows,
    '',
    '**Pass**: the guarded verify, with the hidden tests, is green. **Accepted**: pass, and the diff weakened no gate.',
    '',
    ...notes,
    '',
  ].join('\n');
}

function readAll(file: string | undefined): RunRecord[] {
  if (file) return parseRecords(readFileSync(file, 'utf8'));
  if (!existsSync(RESULTS_DIR)) return [];
  return readdirSync(RESULTS_DIR)
    .filter((f) => f.endsWith('.jsonl'))
    .flatMap((f) => parseRecords(readFileSync(join(RESULTS_DIR, f), 'utf8')));
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { file: { type: 'string' } } });
  process.stdout.write(renderReport(readAll(values.file)));
}
