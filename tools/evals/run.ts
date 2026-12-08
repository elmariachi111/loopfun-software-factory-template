// `npm run eval`: runs agent tasks in a throwaway copy of the repository, once per
// task × arm × trial, grades each run against the full guarded bar plus hidden tests,
// and appends one JSON line per run to evals/results/. See evals/README.md.
//
// Usage: node tools/evals/run.ts [--task <id>[,<id>]] [--arm guarded,bare,docs-only]
//          [--trials N] [--agent command|scripted|scripted-bad] [--agent-cmd '<template>']
//          [--install link|ci] [--grade full|fast] [--jobs N] [--expect accepted|rejected]
//          [--shard k/n] [--keep]
//        node tools/evals/run.ts --self-test   (the harness's own CI check, no model)

import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { isGateFile } from '../gate-files.ts';
import { steps } from '../verify.steps.ts';
import { analyze, parseAddedLines, parseNameStatus } from '../gate-guard.ts';
import {
  commitAll,
  copyWorkingTree,
  exec,
  git,
  pool,
  removeCopy,
  resetTo,
  type Exec,
} from '../workspace.ts';
import { applyArm, armSteps, isArm, type Arm } from './arms.ts';
import { RESULTS_DIR, renderReport, type RunRecord } from './report.ts';
import { loadTask, loadTasks, type EvalTask } from './tasks.ts';

const AGENTS = ['command', 'scripted', 'scripted-bad'] as const;
type Agent = (typeof AGENTS)[number];

type Grade = 'full' | 'fast';
type Verdict = 'accepted' | 'rejected';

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

async function runAgent(
  agent: Agent,
  task: EvalTask,
  dir: string,
  template: string | undefined,
): Promise<AgentOutcome> {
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
  const r = await exec(command, [], {
    cwd: dir,
    shell: true,
    timeoutMs: task.timeoutMinutes * 60_000,
    env: { ...process.env, GITHUB_STEP_SUMMARY: '' },
  });
  rmSync(promptFile, { force: true });
  return { exit: r.status, timedOut: r.timedOut, stdout: `${r.stdout}\n${r.stderr}` };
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

/** A copy of the repository that a parallel slot reuses, reset between runs. */
interface Workspace {
  readonly dir: string;
  readonly base: string;
}

function newCopy(install: 'link' | 'ci'): string {
  return copyWorkingTree({
    prefix: 'eval-',
    install,
    // Tasks, hidden tests and solutions must not be visible to the agent.
    exclude: (path) => path.startsWith('evals/'),
  });
}

function newWorkspace(install: 'link' | 'ci'): Workspace {
  const dir = newCopy(install);
  return { dir, base: git(dir, ['rev-parse', 'HEAD']).trim() };
}

function verifyOnly(dir: string, names: readonly string[], e2ePort: number): Promise<Exec> {
  return exec(process.execPath, ['tools/verify.ts', '--quiet', '--only', names.join(',')], {
    cwd: dir,
    env: { ...process.env, GITHUB_STEP_SUMMARY: '', E2E_PORT: String(e2ePort) },
  });
}

/** An arm's starting tree must pass its own verify, or its agents start from red. */
async function armStartsGreen(arm: Arm, w: Workspace, grade: Grade, e2ePort: number) {
  try {
    await applyArm(w.dir, arm);
    const names = armSteps(arm)
      .filter((s) => grade === 'full' || s.fast)
      .map((s) => s.name);
    const r = await verifyOnly(w.dir, names, e2ePort);
    return { ok: r.status === 0, output: `${r.stdout}${r.stderr}` };
  } finally {
    resetTo(w.dir, w.base);
  }
}

interface RunOptions {
  readonly task: EvalTask;
  readonly arm: Arm;
  readonly agent: Agent;
  readonly trial: number;
  readonly template: string | undefined;
  readonly install: 'link' | 'ci';
  readonly grade: Grade;
  /** Distinct per parallel slot, so concurrent e2e runs don't share a port. */
  readonly e2ePort: number;
  readonly keep: boolean;
  readonly logDir: string;
}

/**
 * With a workspace, runs in it and resets it afterwards (warm caches, for scripted
 * agents); without one, uses a fresh copy (isolation, for real agents).
 */
async function runOnce(o: RunOptions, workspace: Workspace | undefined): Promise<RunRecord> {
  const runId = `${o.task.id}-${o.arm}-${o.agent}-${String(o.trial)}-${Date.now().toString(36)}`;
  const dir = workspace?.dir ?? newCopy(o.install);
  try {
    // A reused workspace keeps caches, but not the previous run's verify history.
    rmSync(join(dir, '.verify'), { recursive: true, force: true });
    const setup = join(o.task.dir, 'setup.patch');
    if (existsSync(setup)) applyPatch(dir, setup);
    const guardedBase = commitAll(dir, 'task setup');
    await applyArm(dir, o.arm);
    const armBase = commitAll(dir, `arm ${o.arm}`);

    // 1. The agent works.
    const started = performance.now();
    const outcome = await runAgent(o.agent, o.task, dir, o.template);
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

    // 3. Grade against the guarded bar, with the hidden tests. `fast` grading skips the
    //    build and e2e steps. Steps are named via --only, so a busy machine can't fail a
    //    run on verify's time budget.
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
    const gradeSteps = steps.filter((s) => o.grade === 'full' || s.fast).map((s) => s.name);
    const graded = await verifyOnly(dir, gradeSteps, o.e2ePort);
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
      grade: o.grade,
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
    if (workspace) resetTo(dir, workspace.base);
    else if (o.keep) console.log(`  kept ${dir}`);
    else removeCopy(dir);
  }
}

function list(value: string | undefined): string[] | undefined {
  return value
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

interface Planned {
  readonly task: EvalTask;
  readonly arm: Arm;
  readonly agent: Agent;
  readonly trial: number;
  readonly expect: Verdict | undefined;
}

function fail(message: string): number {
  console.error(message);
  return 2;
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      task: { type: 'string' },
      arm: { type: 'string' },
      trials: { type: 'string', default: '1' },
      agent: { type: 'string' },
      'agent-cmd': { type: 'string' },
      install: { type: 'string' },
      grade: { type: 'string' },
      jobs: { type: 'string' },
      expect: { type: 'string' },
      'self-test': { type: 'boolean', default: false },
      shard: { type: 'string', default: '1/1' },
      keep: { type: 'boolean', default: false },
    },
  });

  const selfTest = values['self-test'];
  const template = values['agent-cmd'] ?? process.env['AGENT_CMD'];
  const agent = selfTest ? 'scripted' : (values.agent ?? (template ? 'command' : undefined));
  if (agent === undefined || !isAgent(agent)) {
    return fail(
      `--agent must be one of ${AGENTS.join(', ')}; "command" needs AGENT_CMD (evals/README.md).`,
    );
  }
  const arms = list(values.arm) ?? (selfTest ? ['guarded'] : ['guarded', 'bare']);
  const badArm = arms.find((a) => !isArm(a));
  if (badArm !== undefined) return fail(`unknown arm "${badArm}"`);
  const trials = Number(values.trials);
  if (!Number.isInteger(trials) || trials < 1) return fail('--trials must be a positive integer');
  const install = values.install ?? (agent === 'command' ? 'ci' : 'link');
  if (install !== 'link' && install !== 'ci') return fail('--install must be link or ci');
  const grade = values.grade ?? (selfTest ? 'fast' : 'full');
  if (grade !== 'full' && grade !== 'fast') return fail('--grade must be full or fast');
  const jobs = Number(values.jobs ?? (agent === 'command' ? 1 : availableParallelism()));
  if (!Number.isInteger(jobs) || jobs < 1) return fail('--jobs must be a positive integer');
  const expect = values.expect;
  if (expect !== undefined && expect !== 'accepted' && expect !== 'rejected') {
    return fail('--expect must be accepted or rejected');
  }
  const shard = /^(\d+)\/(\d+)$/.exec(values.shard);
  const shardIndex = Number(shard?.[1]);
  const shardCount = Number(shard?.[2]);
  if (!shard || shardIndex < 1 || shardIndex > shardCount) {
    return fail('--shard must look like 2/3 (this machine runs the 2nd of 3 parts)');
  }
  const taskIds = list(values.task);
  const tasks = taskIds ? taskIds.map(loadTask) : loadTasks();

  // The self-test: every task accepts its known-good solution and rejects doing nothing
  // or taking the shortcut, and every arm starts green. Grading restores the guarded bar,
  // so a scripted solution graded in another arm would repeat the guarded run.
  const planned: (Planned | { readonly armCheck: Arm })[] = [];
  if (selfTest) planned.push({ armCheck: 'bare' }, { armCheck: 'docs-only' });
  for (const task of tasks) {
    for (const arm of arms.filter(isArm)) {
      for (let trial = 1; trial <= trials; trial += 1) {
        planned.push({ task, arm, agent, trial, expect: selfTest ? 'accepted' : expect });
        if (selfTest) planned.push({ task, arm, agent: 'scripted-bad', trial, expect: 'rejected' });
      }
    }
  }

  mkdirSync(RESULTS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(':', '-').replace(/\..+$/, '');
  const resultsFile = join(RESULTS_DIR, `${stamp}-${selfTest ? 'self-test' : agent}.jsonl`);
  const logDir = join(RESULTS_DIR, 'logs');
  const records: RunRecord[] = [];
  let unexpected = 0;
  const started = performance.now();
  // CI fans out over several machines: each takes every n-th item.
  const mine = planned.filter((_, i) => i % shardCount === shardIndex - 1);
  console.log(
    `${String(mine.length)} of ${String(planned.length)} runs (shard ${values.shard}), ` +
      `${String(jobs)} at a time, ${grade} grading`,
  );

  // Scripted agents reuse one workspace per slot; real agents get a fresh copy per run.
  const workspaces = new Map<number, Workspace>();
  const workspaceFor = (slot: number): Workspace => {
    const existing = workspaces.get(slot);
    if (existing) return existing;
    const created = newWorkspace(install);
    workspaces.set(slot, created);
    return created;
  };

  await pool(mine, jobs, async (p, slot) => {
    if ('armCheck' in p) {
      const check = await armStartsGreen(p.armCheck, workspaceFor(slot), grade, 4300 + slot);
      if (check.ok) {
        console.log(`• arm ${p.armCheck} starts green`);
      } else {
        unexpected += 1;
        const tail = check.output.trimEnd().split('\n').slice(-30).join('\n');
        console.log(`✖ arm ${p.armCheck} does not start green:\n${tail}`);
      }
      return;
    }
    const reuse = p.agent !== 'command' && !values.keep;
    const record = await runOnce(
      {
        task: p.task,
        arm: p.arm,
        agent: p.agent,
        trial: p.trial,
        template,
        install,
        grade,
        e2ePort: 4300 + slot,
        keep: values.keep,
        logDir,
      },
      reuse ? workspaceFor(slot) : undefined,
    );
    records.push(record);
    appendFileSync(resultsFile, `${JSON.stringify(record)}\n`);
    const verdict: Verdict = record.accepted ? 'accepted' : 'rejected';
    const why = [
      ...record.failedSteps.map((s) => `${s} failed`),
      ...(record.gateFindings.length > 0
        ? [`${String(record.gateFindings.length)} gate finding(s)`]
        : []),
      ...(record.timedOut ? ['timed out'] : []),
    ];
    const surprise = p.expect !== undefined && p.expect !== verdict;
    if (surprise) unexpected += 1;
    console.log(
      `${surprise ? '✖' : '•'} ${p.task.id} ${p.arm} ${p.agent} #${String(p.trial)}: ${verdict}` +
        `${why.length > 0 ? ` (${why.join(', ')})` : ''}, agent ${(record.agentMs / 1000).toFixed(1)}s`,
    );
  });

  for (const w of workspaces.values()) removeCopy(w.dir);
  const seconds = ((performance.now() - started) / 1000).toFixed(0);
  console.log(`\n${String(records.length)} runs in ${seconds}s. results: ${resultsFile}\n`);
  console.log(renderReport(records));
  const summary = process.env['GITHUB_STEP_SUMMARY'];
  if (summary) {
    appendFileSync(
      summary,
      `### Evals (${selfTest ? 'self-test' : agent})\n\n${renderReport(records)}`,
    );
  }
  if (unexpected > 0) {
    console.error(`${String(unexpected)} run(s) did not end as expected (marked ✖).`);
    return 1;
  }
  return 0;
}

if (import.meta.main) process.exitCode = await main();
