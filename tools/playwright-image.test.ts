// CI and the devcontainer run e2e tests in Playwright's image instead of installing a
// browser per run. The browser in the image only works with the same @playwright/test
// version, so every image reference must carry exactly that version.

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const IMAGE = /mcr\.microsoft\.com\/playwright:v([\d.]+)-[a-z]+@sha256:[0-9a-f]{64}/g;

const packageJson: unknown = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const devDependencies: unknown =
  typeof packageJson === 'object' && packageJson !== null
    ? Reflect.get(packageJson, 'devDependencies')
    : undefined;
const playwrightVersion: unknown =
  typeof devDependencies === 'object' && devDependencies !== null
    ? Reflect.get(devDependencies, '@playwright/test')
    : undefined;

const files = [
  ...readdirSync(join(ROOT, '.github/workflows')).map((f) => `.github/workflows/${f}`),
  '.devcontainer/devcontainer.json',
];
const references = files.flatMap((file) =>
  [...readFileSync(join(ROOT, file), 'utf8').matchAll(IMAGE)].map((m) => ({
    file,
    version: m[1],
  })),
);

test('the Playwright image is used, pinned by digest', () => {
  expect(references.map((r) => r.file)).toEqual(
    expect.arrayContaining([
      '.github/workflows/ci.yml',
      '.github/workflows/evals.yml',
      '.devcontainer/devcontainer.json',
    ]),
  );
});

test.each(references)('$file uses the image for @playwright/test $version', ({ version }) => {
  expect(version).toBe(playwrightVersion);
});
