// Throwaway copies of the repository, for gate tests and evals. A copy holds the
// working tree (tracked and untracked files, not ignored ones, so uncommitted changes
// count) in its own git repository with one baseline commit.

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

/** Caches that stay per copy when node_modules is linked, so copies don't share them. */
const PER_COPY = new Set(['.cache', '.tmp', '.vite', '.vitest']);

export function git(cwd: string, args: readonly string[]): string {
  return execFileSync(
    'git',
    ['-c', 'user.name=workspace', '-c', 'user.email=workspace@localhost', ...args],
    { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] },
  );
}

export interface CopyOptions {
  readonly prefix: string;
  /**
   * `link`: node_modules entries are symlinks to ours (fast; caches stay per copy).
   * `ci`: a real `npm ci`, for agents that may install packages.
   */
  readonly install: 'link' | 'ci';
  /** Paths (relative, forward slashes) to leave out of the copy. */
  readonly exclude?: (path: string) => boolean;
}

/** Returns the copy's directory; its HEAD is a commit of the copied tree. */
export function copyWorkingTree(options: CopyOptions): string {
  const dir = mkdtempSync(join(tmpdir(), options.prefix));
  const files = git(ROOT, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0')
    // node_modules is skipped by name too: `node_modules/` in .gitignore misses a symlink.
    .filter((f) => f !== '' && f !== 'node_modules' && existsSync(join(ROOT, f)))
    .filter((f) => !options.exclude?.(f));
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    cpSync(join(ROOT, file), join(dir, file));
  }
  if (options.install === 'link') {
    mkdirSync(join(dir, 'node_modules'));
    for (const entry of readdirSync(join(ROOT, 'node_modules'))) {
      if (!PER_COPY.has(entry)) {
        symlinkSync(join(ROOT, 'node_modules', entry), join(dir, 'node_modules', entry));
      }
    }
  } else {
    execFileSync('npm', ['ci', '--prefer-offline', '--no-audit', '--no-fund', '--loglevel=error'], {
      cwd: dir,
      stdio: 'inherit',
    });
  }
  git(dir, ['init', '-q', '-b', 'main']);
  commitAll(dir, 'baseline');
  return dir;
}

/** Commits everything (even nothing) and returns the new commit's sha. */
export function commitAll(dir: string, message: string): string {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '--no-verify', '--allow-empty', '-m', message]);
  return git(dir, ['rev-parse', 'HEAD']).trim();
}

export function resetTo(dir: string, sha: string): void {
  git(dir, ['reset', '-q', '--hard', sha]);
  git(dir, ['clean', '-q', '-fd']);
}

export function removeCopy(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}
