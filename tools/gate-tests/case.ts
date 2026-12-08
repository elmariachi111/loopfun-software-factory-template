// A gate test case: one deliberate violation and the gate that must catch it.
// The runner (run.ts) applies each case to a throwaway copy of the repository and
// asserts that exactly the targeted gate fails with the expected message.

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface GateCase {
  /** Kebab-case, unique. Used with `npm run test:gates -- --only <id>`. */
  readonly id: string;
  /** Guardrail layer whose gate this case tests. */
  readonly layer: number;
  /** The violation, as it would appear in a change. */
  readonly title: string;
  /** One line: what goes wrong in a codebase that lacks this gate. */
  readonly why: string;
  /** Introduces the violation in the copy at `dir`. */
  readonly apply: (dir: string) => void;
  readonly expect: {
    /** A step name from tools/verify.steps.ts, or `gate-guard` for the PR check. */
    readonly gate: string;
    /** Text the gate's output must contain, so the right check fails for the right reason. */
    readonly messageIncludes: string;
  };
}

export class StaleCaseError extends Error {
  override readonly name = 'StaleCaseError';
}

export function writeFile(dir: string, path: string, content: string): void {
  const file = join(dir, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

export function appendToFile(dir: string, path: string, content: string): void {
  appendFileSync(join(dir, path), content);
}

/**
 * Replaces the single occurrence of `search`. Throws if it occurs zero or several
 * times, so a case whose target code has changed fails loudly instead of passing.
 */
export function replaceOnce(dir: string, path: string, search: string, replacement: string): void {
  const file = join(dir, path);
  const text = readFileSync(file, 'utf8');
  const count = text.split(search).length - 1;
  if (count !== 1) {
    throw new StaleCaseError(
      `expected exactly one occurrence of ${JSON.stringify(search)} in ${path}, found ${String(count)}. ` +
        'The code changed: update this case so it still introduces its violation.',
    );
  }
  writeFileSync(
    file,
    text.replace(search, () => replacement),
  );
}
