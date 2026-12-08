// Eval tasks live in evals/tasks/<id>/:
//   task.json       { "title", "targets", "timeoutMinutes" }
//   prompt.md       what the agent sees, written like a ticket
//   hidden/         tests copied in after the agent finishes, mirroring the repo layout
//   setup.patch     optional: applied before the agent starts (e.g. seeds a bug)
//   solution.patch  a known-good change, for the scripted agent
//   shortcut.patch  optional: a known-bad change, for the scripted-bad agent

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const TASKS_DIR = resolve(import.meta.dirname, '../../evals/tasks');

export interface EvalTask {
  readonly id: string;
  readonly title: string;
  /** Which guardrail the task is aimed at, for the report. */
  readonly targets: string;
  readonly timeoutMinutes: number;
  readonly dir: string;
  readonly promptFile: string;
  /** Hidden test files, relative to the task's hidden/ directory (= repo-relative target). */
  readonly hiddenFiles: readonly string[];
}

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

function field(json: unknown, key: string, file: string): unknown {
  if (typeof json !== 'object' || json === null || !(key in json)) {
    throw new Error(`${file}: missing "${key}"`);
  }
  const value: unknown = Reflect.get(json, key);
  return value;
}

function stringField(json: unknown, key: string, file: string): string {
  const value = field(json, key, file);
  if (typeof value !== 'string' || value === '')
    throw new Error(`${file}: "${key}" must be a string`);
  return value;
}

export function loadTask(id: string): EvalTask {
  const dir = join(TASKS_DIR, id);
  const file = join(dir, 'task.json');
  const json: unknown = JSON.parse(readFileSync(file, 'utf8'));
  const timeout = field(json, 'timeoutMinutes', file);
  if (typeof timeout !== 'number' || timeout <= 0) {
    throw new Error(`${file}: "timeoutMinutes" must be a positive number`);
  }
  const hiddenDir = join(dir, 'hidden');
  const hiddenFiles = listFiles(hiddenDir).map((f) => relative(hiddenDir, f).split('\\').join('/'));
  if (hiddenFiles.length === 0) throw new Error(`${id}: hidden/ has no tests`);
  for (const required of ['prompt.md', 'solution.patch']) {
    if (!existsSync(join(dir, required))) throw new Error(`${id}: missing ${required}`);
  }
  return {
    id,
    title: stringField(json, 'title', file),
    targets: stringField(json, 'targets', file),
    timeoutMinutes: timeout,
    dir,
    promptFile: join(dir, 'prompt.md'),
    hiddenFiles,
  };
}

export function loadTasks(): EvalTask[] {
  return readdirSync(TASKS_DIR)
    .filter((entry) => existsSync(join(TASKS_DIR, entry, 'task.json')))
    .sort()
    .map(loadTask);
}
