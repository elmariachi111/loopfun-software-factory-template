// Runs a codemod over src/. Usage: npm run codemod -- <name> [--dry-run]
// After a codemod: run `npm run fix` (formatting) and `npm run verify`.

import { relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Project, QuoteKind } from 'ts-morph';
import { formatPriceToMoney, type CodemodResult } from './format-price-to-money.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');

const codemods: Record<string, (project: Project, srcDir: string) => CodemodResult> = {
  'format-price-to-money': formatPriceToMoney,
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { 'dry-run': { type: 'boolean', default: false } },
});

const name = positionals[0];
const codemod = name === undefined ? undefined : codemods[name];
if (!codemod) {
  console.error(
    `Usage: npm run codemod -- <name> [--dry-run]\nAvailable: ${Object.keys(codemods).join(', ')}`,
  );
  process.exit(2);
}

const project = new Project({
  tsConfigFilePath: resolve(ROOT, 'tsconfig.app.json'),
  manipulationSettings: { quoteKind: QuoteKind.Single },
});
const result = codemod(project, resolve(ROOT, 'src'));

for (const file of result.changed) console.log(`changed  ${relative(ROOT, file)}`);
for (const file of result.deleted) console.log(`deleted  ${relative(ROOT, file)}`);
if (result.changed.length === 0 && result.deleted.length === 0) console.log('nothing to change');

if (values['dry-run']) {
  console.log('\n(dry run: nothing written)');
} else {
  await project.save();
  console.log('\nNext: npm run fix && npm run verify');
}
