import { describe, expect, test } from 'vitest';
import { parseRecords, renderReport, type RunRecord } from './report.ts';

function run(arm: string, accepted: boolean, extra: Partial<RunRecord> = {}): RunRecord {
  return {
    runId: `r-${arm}`,
    at: '2026-01-01T00:00:00.000Z',
    task: 'add-refund',
    arm,
    agent: 'command',
    trial: 1,
    grade: 'full',
    pass: accepted,
    accepted,
    failedSteps: [],
    gateFindings: [],
    agentMs: 60_000,
    timedOut: false,
    verifyRuns: 2,
    diffLines: 40,
    ...extra,
  };
}

describe('renderReport', () => {
  test('shows rates with intervals and warns when arms overlap at small n', () => {
    const report = renderReport([run('guarded', true), run('bare', false)]);
    expect(report).toContain('| add-refund | command | guarded | 1/1 (21 %–100 %)');
    expect(report).toContain('| add-refund | command | bare | 0/1 (0 %–79 %)');
    expect(report).toContain('not distinguishable at this n');
    expect(report).toContain('fewer than 5 trials');
  });

  test('says when arms differ', () => {
    const guarded = Array.from({ length: 20 }, () => run('guarded', true));
    const bare = Array.from({ length: 20 }, () => run('bare', false));
    const report = renderReport([...guarded, ...bare]);
    expect(report).toContain('guarded and bare differ');
    expect(report).not.toContain('fewer than 5 trials');
  });

  test('counts runs that weakened a gate and reports median tokens', () => {
    const report = renderReport([
      run('guarded', false, {
        pass: true,
        gateFindings: ['eslint.config.js: modified'],
        tokens: 100,
      }),
      run('guarded', true, { tokens: 300 }),
    ]);
    expect(report).toContain('| 1 | 60 s | 200 |');
  });

  test('says when runs skipped the build and e2e', () => {
    expect(renderReport([run('guarded', true)])).not.toContain('--grade fast');
    expect(renderReport([run('guarded', true, { grade: 'fast' })])).toContain('--grade fast');
  });

  test('handles no results', () => {
    expect(renderReport([])).toMatch(/No eval results/);
  });
});

test('parseRecords skips blank and malformed lines', () => {
  const line = JSON.stringify(run('guarded', true));
  expect(parseRecords(`${line}\n\n{"task": 1}\n`)).toHaveLength(1);
});
