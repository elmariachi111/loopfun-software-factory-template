import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Project, QuoteKind, ts } from 'ts-morph';
import { expect, test } from 'vitest';
import { formatPriceToMoney } from './format-price-to-money.ts';

const FIXTURES = join(import.meta.dirname, '__fixtures__', 'format-price-to-money');
const SRC = '/repo/src';

function readTree(dir: string): Record<string, string> {
  const entries = readdirSync(dir, { recursive: true, withFileTypes: true });
  return Object.fromEntries(
    entries
      .filter((e) => e.isFile())
      .map((e): [string, string] => {
        const path = join(e.parentPath, e.name);
        return [relative(dir, path), readFileSync(path, 'utf8')];
      })
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

test('replaces formatPrice with formatMoney and deletes the legacy helper', () => {
  const project = new Project({
    useInMemoryFileSystem: true,
    manipulationSettings: { quoteKind: QuoteKind.Single },
    compilerOptions: {
      allowImportingTsExtensions: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      noEmit: true,
    },
  });
  for (const [path, content] of Object.entries(readTree(join(FIXTURES, 'input')))) {
    project.createSourceFile(join(SRC, path), content);
  }

  const result = formatPriceToMoney(project, SRC);

  const actual = Object.fromEntries(
    project
      .getSourceFiles()
      .map((file): [string, string] => [relative(SRC, file.getFilePath()), file.getFullText()])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  expect(actual).toEqual(readTree(join(FIXTURES, 'expected')));
  expect(result.deleted.map((f) => relative(SRC, f))).toEqual(['shared/format-price.ts']);
});
