// Claude Code PreToolUse hook: editing a quality-gate file needs a human's OK.
// This is the early, soft warning; the hard check is the gate guard in CI.

import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { isGateFile } from '../gate-files.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');

const raw = process.stdin.isTTY ? '' : readFileSync(0, 'utf8').trim();
const input = (raw ? JSON.parse(raw) : {}) as { tool_input?: { file_path?: unknown } };
const path = input.tool_input?.file_path;
if (typeof path !== 'string') process.exit(0);

const rel = relative(ROOT, resolve(ROOT, path)).split('\\').join('/');
if (!isGateFile(rel)) process.exit(0);

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: `${rel} defines a quality gate. Changing it changes what "green" means. Never weaken a gate to get green; if the gate is wrong, explain why and make the change in its own commit.`,
    },
  }),
);
