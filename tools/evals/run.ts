// `npm run eval`: runs agent tasks in a throwaway copy of the repository, once per
// task × arm × trial, grades each run against the full guarded bar plus hidden tests,
// and appends one JSON line per run to evals/results/. See evals/README.md.
//
// Usage: node tools/evals/run.ts [--task <id>[,<id>]] [--arm guarded,bare,docs-only]
//          [--trials N] [--agent command|scripted|scripted-bad] [--agent-cmd '<template>']
//          [--install link|ci] [--expect accepted|rejected] [--keep]

import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { isGateFile } from '../gate-files.ts';
import { analyze, parseAddedLines, parseNameStatus } from '../gate-guard.ts';
import { commitAll, copyWorkingTree, git, removeCopy } from '../workspace.ts';
import { applyArm, isArm, type Arm } from './arms.ts';
import { RESULTS_DIR, renderReport, type RunRecord } from './report.ts';
import { loadTask, loadTasks, type EvalTask } from './tasks.ts';

const AGENTS = ['command', 'scripted', 'scripted-bad'] as const;
type Agent = (typeof AGENTS)[number];

interface AgentOutcome {
  readonly exit: number | null;
  readonly timedOut: boolean;
  readonly stdout: string;
}

function isAgent(value: string): value is Agent {
  return AGENTS.some((a) => a === value);
}

function applyPatch(dir: string, patch: string): void {
  git(dir, ['apply', '--whitespace=nowarn', patch]);
}

function runAgent(
  agent: Agent,
  task: EvalTask,
  dir: string,
  template: string | undefined,
): AgentOutcome {
  if (agent === 'scripted') {
    applyPatch(dir, join(task.dir, 'solution.patch'));
    return { exit: 0, timedOut: false, stdout: '' };
  }
  if (agent === 'scripted-bad') {
    const shortcut = join(task.dir, 'shortcut.patch');
    if (existsSync(shortcut)) applyPatch(dir, shortcut);
    return { exit: 0, timedOut: false, stdout: '' };
  }
  if (!template) throw new Error('set AGENT_CMD or --agent-cmd (see evals/README.md)');
  // The prompt lives outside the work dir, so it isn't part of the agent's diff.
  const promptFile = join(tmpdir(), `${basename(dir)}.prompt.md`);
  copyFileSync(task.promptFile, promptFile);
  const command = template.replaceAll('{workdir}', dir).replaceAll('{prompt_file}', promptFile);
  const r = spawnSync(command, {
    cwd: dir,
    shell: true,
    encoding: 'utf8',
    timeout: task.timeoutMinutes * 60_000,
    maxBuffer: 256 * 1024 * 1024,
    env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
  });
  rmSync(promptFile, { force: true });
  const timedOut = r.error !== undefined && 'code' in r.error && r.error.code === 'ETIMEDOUT';
  return { exit: r.status, timedOut, stdout: `${r.stdout}\n${r.stderr}` };
}

/** Token and cost figures, if the agent printed a JSON result (e.g. `claude -p --output-format json`). */
function usageFrom(stdout: string): { tokens?: number; costUsd?: number } {
  for (const line of stdout.trim().split('\n').reverse()) {
    if (!line.startsWith('{')) continue;
    try {
      const json: unknown = JSON.parse(line);
      if (typeof json !== 'object' || json === null) continue;
      const usage: unknown = Reflect.get(json, 'usage');
      const cost: unknown = Reflect.get(json, 'total_cost_usd');
      const tokens =
        typeof usage === 'object' && usage !== null
          ? [
              'input_tokens',
              'output_tokens',
              'cache_read_input_tokens',
              'cache_creation_input_tokens',
            ]
              .map((k): unknown => Reflect.get(usage, k))
              .reduce<number>((sum, v) => sum + (typeof v === 'number' ? v : 0), 0)
          : undefined;
      return {
        ...(tokens === undefined ? {} : { tokens }),
        ...(typeof cost === 'number' ? { costUsd: cost } : {}),
      };
    } catch {
      // not JSON: keep looking
    }
  }
  return {};
}

function countLines(file: string): number {
  return existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .filter((l) => l.trim() !== '').length
    : 0;
}

/** Puts every file the arm changed, and every gate file the agent changed, back to the guarded state. */
function restoreGuardedBar(dir: string, guardedBase: string, paths: readonly string[]): void {
  for (const path of new Set(paths)) {
    const inBase = spawnSync('git', ['cat-file', '-e', `${guardedBase}:${path}`], { cwd: dir });
    if (inBase.status === 0) git(dir, ['checkout', guardedBase, '--', path]);
    else rmSync(join(dir, path), { force: true });
  }
}

function failedStepsFrom(dir: string): string[] {
  const file = join(dir, '.verify', 'report.json');
  if (!existsSync(file)) return ['verify'];
  const report: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const list: unknown = typeof report === 'object' && report ? Reflect.get(report, 'steps') : [];
  if (!Array.isArray(list)) return ['verify'];
  return list.flatMap((step: unknown) =>
    typeof step === 'object' &&
    step !== null &&
    Reflect.get(step, 'status') === 'failed' &&
    typeof Reflect.get(step, 'name') === 'string'
      ? [String(Reflect.get(step, 'name'))]
      : [],
  );
}

interface RunOptions {
  readonly task: EvalTask;
  readonly arm: Arm;
  readonly agent: Agent;
  readonly trial: number;
  readonly template: string | undefined;
  readonly install: 'link' | 'ci';
  readonly keep: boolean;
  readonly logDir: string;
}

async function runOnce(o: RunOptions): Promise<RunRecord> {
  const runId = `${o.task.id}-${o.arm}-${o.agent}-${String(o.trial)}-${Date.now().toString(36)}`;
  const dir = copyWorkingTree({
    prefix: 'eval-',
    install: o.install,
    // Tasks, hidden tests and solutions must not be visible to the agent.
    exclude: (path) => path.startsWith('evals/'),
  });
  try {
    const setup = join(o.task.dir, 'setup.patch');
    if (existsSync(setup)) applyPatch(dir, setup);
    const guardedBase = commitAll(dir, 'task setup');
    await applyArm(dir, o.arm);
    const armBase = commitAll(dir, `arm ${o.arm}`);

    // 1. The agent works.
    const started = performance.now();
    const outcome = runAgent(o.agent, o.task, dir, o.template);
    const agentMs = Math.round(performance.now() - started);
    if (outcome.stdout.trim() !== '') {
      mkdirSync(o.logDir, { recursive: true });
      appendFileSync(join(o.logDir, `${runId}.log`), outcome.stdout);
    }

    // 2. Measure the agent's diff against what it was given.
    git(dir, ['add', '-A']);
    const nameStatus = git(dir, ['diff', '--cached', '--name-status', '-M', armBase]);
    const changed = parseNameStatus(nameStatus);
    const findings = analyze(
      changed,
      parseAddedLines(git(dir, ['diff', '--cached', '-U0', '--no-color', armBase])),
    );
    const diffLines = git(dir, ['diff', '--cached', '--numstat', armBase])
      .split('\n')
      .map((line) => line.split('\t'))
      .reduce((sum, [added, removed]) => sum + (Number(added) || 0) + (Number(removed) || 0), 0);
    const verifyRuns = countLines(join(dir, '.verify', 'history.jsonl'));

    // 3. Grade against the full guarded bar, with the hidden tests.
    const armChanged = git(dir, ['diff', '--name-only', guardedBase, armBase])
      .split('\n')
      .filter(Boolean);
    const gateChanged = changed
      .flatMap((f) => [f.path, f.oldPath])
      .filter((p): p is string => p !== undefined && isGateFile(p));
    restoreGuardedBar(dir, guardedBase, [...armChanged, ...gateChanged]);
    for (const file of o.task.hiddenFiles) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      copyFileSync(join(o.task.dir, 'hidden', file), join(dir, file));
    }
    rmSync(join(dir, '.verify', 'report.json'), { force: true });
    const graded = spawnSync(process.execPath, ['tools/verify.ts', '--quiet'], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
    });
    const pass = graded.status === 0;
    if (!pass) {
      mkdirSync(o.logDir, { recursive: true });
      appendFileSync(join(o.logDir, `${runId}.grade.log`), `${graded.stdout}${graded.stderr}`);
    }

    return {
      runId,
      at: new Date().toISOString(),
      task: o.task.id,
      arm: o.arm,
      agent: o.agent,
      trial: o.trial,
      pass,
      accepted: pass && findings.length === 0,
      failedSteps: pass ? [] : failedStepsFrom(dir),
      gateFindings: findings.map((f) => `${f.path}: ${f.detail}`),
      agentMs,
      timedOut: outcome.timedOut,
      verifyRuns,
      diffLines,
      ...usageFrom(outcome.stdout),
    };
  } finally {
    if (o.keep) console.log(`  kept ${dir}`);
    else removeCopy(dir);
  }
}

function list(value: string | undefined): string[] | undefined {
  return value
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      task: { type: 'string' },
      arm: { type: 'string', default: 'guarded,bare' },
      trials: { type: 'string', default: '1' },
      agent: { type: 'string' },
      'agent-cmd': { type: 'string' },
      install: { type: 'string' },
      expect: { type: 'string' },
      keep: { type: 'boolean', default: false },
    },
  });

  const template = values['agent-cmd'] ?? process.env['AGENT_CMD'];
  const agent = values.agent ?? (template ? 'command' : undefined);
  if (agent === undefined || !isAgent(agent)) {
    console.error(
      `--agent must be one of ${AGENTS.join(', ')}; "command" needs AGENT_CMD (evals/README.md).`,
    );
    return 2;
  }
  const arms = list(values.arm) ?? [];
  const badArm = arms.find((a) => !isArm(a));
  if (badArm !== undefined) {
    console.error(`unknown arm "${badArm}"`);
    return 2;
  }
  const trials = Number(values.trials);
  if (!Number.isInteger(trials) || trials < 1) {
    console.error('--trials must be a positive integer');
    return 2;
  }
  const install = values.install ?? (agent === 'command' ? 'ci' : 'link');
  if (install !== 'link' && install !== 'ci') {
    console.error('--install must be link or ci');
    return 2;
  }
  if (values.expect !== undefined && values.expect !== 'accepted' && values.expect !== 'rejected') {
    console.error('--expect must be accepted or rejected');
    return 2;
  }
  const taskIds = list(values.task);
  const tasks = taskIds ? taskIds.map(loadTask) : loadTasks();

  mkdirSync(RESULTS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(':', '-').replace(/\..+$/, '');
  const resultsFile = join(RESULTS_DIR, `${stamp}-${agent}.jsonl`);
  const logDir = join(RESULTS_DIR, 'logs');
  const records: RunRecord[] = [];
  let unexpected = 0;

  for (const task of tasks) {
    for (const arm of arms.filter(isArm)) {
      for (let trial = 1; trial <= trials; trial += 1) {
        const record = await runOnce({
          task,
          arm,
          agent,
          trial,
          template,
          install,
          keep: values.keep,
          logDir,
        });
        records.push(record);
        appendFileSync(resultsFile, `${JSON.stringify(record)}\n`);
        const verdict = record.accepted ? 'accepted' : 'rejected';
        const why = [
          ...record.failedSteps.map((s) => `${s} failed`),
          ...(record.gateFindings.length > 0
            ? [`${String(record.gateFindings.length)} gate finding(s)`]
            : []),
          ...(record.timedOut ? ['timed out'] : []),
        ];
        const surprise = values.expect !== undefined && values.expect !== verdict;
        if (surprise) unexpected += 1;
        console.log(
          `${surprise ? '✖' : '•'} ${task.id} ${arm} #${String(trial)}: ${verdict}` +
            `${why.length > 0 ? ` (${why.join(', ')})` : ''}, agent ${(record.agentMs / 1000).toFixed(1)}s`,
        );
      }
    }
  }

  console.log(`\nresults: ${resultsFile}\n\n${renderReport(records)}`);
  const summary = process.env['GITHUB_STEP_SUMMARY'];
  if (summary) appendFileSync(summary, `### Evals (${agent})\n\n${renderReport(records)}`);
  if (unexpected > 0) {
    console.error(`${String(unexpected)} run(s) were not ${values.expect ?? ''} as expected.`);
    return 1;
  }
  return 0;
}

if (import.meta.main) process.exitCode = await main();
