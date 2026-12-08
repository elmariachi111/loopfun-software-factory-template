// Fast per-file feedback after an agent edits a file: auto-fix and format it, then
// report whatever lint errors remain.
//
//   Claude Code: PostToolUse hook (.claude/settings.json); reads the hook JSON on stdin.
//                Exit code 2 shows stderr to the model.
//   Any harness: npm run check:file -- <path>

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..');
const LINTABLE = /\.(ts|tsx|js|mjs|cjs)$/;
const FORMATTABLE = /\.(ts|tsx|js|mjs|cjs|json|md|css|html|ya?ml)$/;

function fileFromStdin(): string | undefined {
  if (process.stdin.isTTY) return undefined;
  const raw = readFileSync(0, 'utf8').trim();
  if (!raw) return undefined;
  const input = JSON.parse(raw) as { tool_input?: { file_path?: unknown } };
  const path = input.tool_input?.file_path;
  return typeof path === 'string' ? path : undefined;
}

function run(command: string, args: readonly string[]) {
  return spawnSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${join(ROOT, 'node_modules', '.bin')}${delimiter}${process.env['PATH'] ?? ''}`,
    },
  });
}

const target = process.argv[2] ?? fileFromStdin();
if (!target) process.exit(0);

const absolute = resolve(ROOT, target);
const rel = relative(ROOT, absolute);
if (rel.startsWith('..') || rel.includes('node_modules') || !existsSync(absolute)) process.exit(0);

if (LINTABLE.test(rel)) run('eslint', ['--fix', '--no-warn-ignored', rel]);
if (FORMATTABLE.test(rel))
  run('prettier', ['--write', '--log-level', 'silent', '--ignore-unknown', rel]);

if (LINTABLE.test(rel)) {
  const lint = run('eslint', ['--no-warn-ignored', '--max-warnings', '0', rel]);
  if (lint.status !== 0) {
    process.stderr.write(
      `Lint errors remain in ${rel} after auto-fix. Each message says how to fix it:\n${lint.stdout}${lint.stderr}`,
    );
    process.exit(2);
  }
}
