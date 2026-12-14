// Gate guard: "never weaken a gate to get green" as a check instead of a request.
//
// Fails a pull request that changes a quality-gate file (tools/gate-files.ts) or adds an
// escape hatch (eslint-disable, @ts-expect-error, skipped or focused tests), unless the
// PR carries the `gates-changed` label. With the label it passes and lists every
// flagged change for the reviewer.
//
// Usage: node tools/gate-guard.ts --base origin/main [--labels gates-changed,other]
//        (labels can also come from the GATE_GUARD_LABELS environment variable)

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isGateFile } from './gate-files.ts';

export const OVERRIDE_LABEL = 'gates-changed';

export interface ChangedFile {
  readonly status: string;
  readonly path: string;
  readonly oldPath?: string;
}

export interface AddedLine {
  readonly path: string;
  readonly line: number;
  readonly text: string;
}

export interface Finding {
  readonly kind: 'gate-file' | 'escape-hatch';
  readonly path: string;
  readonly detail: string;
}

const ESCAPE_HATCHES: readonly { readonly pattern: RegExp; readonly label: string }[] = [
  // Comments and calls only: prose that mentions these words is fine.
  { pattern: /(\/\/|\/\*)\s*eslint-disable/, label: 'eslint-disable comment' },
  {
    pattern: /(\/\/|\/\*)\s*@ts-(expect-error|ignore|nocheck)/,
    label: 'TypeScript suppression comment',
  },
  { pattern: /\b(test|it|describe)\.(skip|only|fixme)\s*\(/, label: 'skipped or focused test' },
  { pattern: /\b(xit|xtest|xdescribe|fit|fdescribe)\(/, label: 'skipped or focused test' },
];

const CODE_FILE = /\.(ts|tsx|js|mjs|cjs)$/;
// A new golden file pins output that wasn't pinned before: it adds a check and can't
// loosen one. Changing, deleting or renaming an existing golden is still flagged.
const GOLDEN_FILE = /(^|\/)__golden__\//;

function addsGolden(file: ChangedFile): boolean {
  return file.status === 'A' && GOLDEN_FILE.test(file.path);
}
// The guard's own sources, fixtures and gate test cases contain the patterns on purpose.
// They are gate files themselves, so changing them still needs the label.
const EXEMPT = /(^tools\/gate-guard(\.test)?\.ts$|^tools\/gate-tests\/|__fixtures__\/)/;

/** Parses `git diff --name-status -M` output. */
export function parseNameStatus(output: string): ChangedFile[] {
  return output
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const [status = '', first = '', second] = line.split('\t');
      return second === undefined
        ? { status, path: first }
        : { status, path: second, oldPath: first };
    });
}

/** Extracts added lines from `git diff -U0` output. */
export function parseAddedLines(diff: string): AddedLine[] {
  const added: AddedLine[] = [];
  let path: string | undefined;
  let next = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      path = line === '+++ /dev/null' ? undefined : line.replace(/^\+\+\+ b\//, '');
    } else if (line.startsWith('@@')) {
      const match = /\+(\d+)/.exec(line);
      next = match?.[1] ? Number(match[1]) : 0;
    } else if (path && line.startsWith('+')) {
      added.push({ path, line: next, text: line.slice(1) });
      next += 1;
    } else if (!line.startsWith('-') && !line.startsWith('\\')) {
      next += 1;
    }
  }
  return added;
}

export function analyze(files: readonly ChangedFile[], added: readonly AddedLine[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of files) {
    if (addsGolden(file)) continue;
    const touched = [file.path, file.oldPath].filter((p): p is string => p !== undefined);
    const gate = touched.find(isGateFile);
    if (gate) {
      findings.push({ kind: 'gate-file', path: gate, detail: `gate file ${describe(file)}` });
    }
  }
  for (const line of added) {
    if (!CODE_FILE.test(line.path) || EXEMPT.test(line.path)) continue;
    for (const hatch of ESCAPE_HATCHES) {
      if (hatch.pattern.test(line.text)) {
        findings.push({
          kind: 'escape-hatch',
          path: `${line.path}:${line.line}`,
          detail: `${hatch.label} added: ${line.text.trim()}`,
        });
      }
    }
  }
  return findings;
}

function describe(file: ChangedFile): string {
  const verb: Record<string, string> = { A: 'added', M: 'modified', D: 'deleted', T: 'changed' };
  if (file.status.startsWith('R')) return `renamed from ${file.oldPath ?? '?'}`;
  if (file.status.startsWith('C')) return `copied from ${file.oldPath ?? '?'}`;
  return verb[file.status] ?? `changed (${file.status})`;
}

export function decide(findings: readonly Finding[], labels: readonly string[]): boolean {
  return findings.length === 0 || labels.includes(OVERRIDE_LABEL);
}

function git(args: readonly string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function main(): number {
  const { values } = parseArgs({
    options: { base: { type: 'string', default: 'origin/main' }, labels: { type: 'string' } },
  });
  const range = `${values.base}...HEAD`;
  const labels = (values.labels ?? process.env['GATE_GUARD_LABELS'] ?? '')
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean);

  const findings = analyze(
    parseNameStatus(git(['diff', '--name-status', '-M', range])),
    parseAddedLines(git(['diff', '-U0', '--no-color', range])),
  );
  const ok = decide(findings, labels);

  const lines = findings.map((f) => `- \`${f.path}\`: ${f.detail}`);
  if (findings.length === 0) {
    console.log('gate guard: no quality gates changed, no escape hatches added.');
  } else if (ok) {
    console.log(`gate guard: passed with label "${OVERRIDE_LABEL}". Reviewer, check these:`);
    console.log(lines.join('\n'));
  } else {
    console.log(`gate guard: this change weakens or alters quality gates:\n${lines.join('\n')}`);
    console.log(
      `\nFix: remove these changes and fix the code instead. If a gate really is wrong, ` +
        `explain why in the PR and add the "${OVERRIDE_LABEL}" label so a reviewer decides.`,
    );
  }

  const summary = process.env['GITHUB_STEP_SUMMARY'];
  if (summary && findings.length > 0) {
    appendFileSync(
      summary,
      `### Gate guard: ${ok ? `passed with \`${OVERRIDE_LABEL}\`` : 'failed'}\n\n${lines.join('\n')}\n`,
    );
  }
  return ok ? 0 : 1;
}

if (import.meta.main) process.exitCode = main();
