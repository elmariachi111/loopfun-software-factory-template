// Claude Code Stop hook: before the agent may finish, `verify:fast` must be green.
// If it is red, the stop is blocked and the agent gets the failure summary as its next
// instruction. To avoid endless loops, a second consecutive block is not issued.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..');

const raw = process.stdin.isTTY ? '' : readFileSync(0, 'utf8').trim();
const input = (raw ? JSON.parse(raw) : {}) as { stop_hook_active?: unknown };

const result = spawnSync('node', ['tools/verify.ts', '--fast', '--quiet'], {
  cwd: ROOT,
  encoding: 'utf8',
  env: {
    ...process.env,
    PATH: `${join(ROOT, 'node_modules', '.bin')}${delimiter}${process.env['PATH'] ?? ''}`,
  },
});

if (result.status === 0) process.exit(0);

const output = `${result.stdout}${result.stderr}`.trim().split('\n').slice(-80).join('\n');
if (input.stop_hook_active === true) {
  process.stderr.write(`verify:fast is still failing:\n${output}\n`);
  process.exit(0);
}

process.stdout.write(
  JSON.stringify({
    decision: 'block',
    reason: `verify:fast is failing, so the work is not done yet. Fix the failures below (never by weakening a gate), then finish.\n\n${output}`,
  }),
);
