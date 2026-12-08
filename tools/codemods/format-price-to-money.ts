// Codemod: replace the legacy `formatPrice(cents: number)` helper from src/shared with
// `formatMoney(amount: Money)` from the orders module, then delete the legacy helper.
//
// Why a codemod and not find-and-replace: it follows the import binding (aliases,
// shadowed local functions with the same name), rewrites imports per file, and
// deletes the old export. Afterwards `tsc` reports any call site that passed a raw
// number instead of `Money`, so the type checker finishes the job.

import { join, relative, dirname, sep } from 'node:path';
import { Node, type Project, type SourceFile } from 'ts-morph';

export interface CodemodResult {
  readonly changed: readonly string[];
  readonly deleted: readonly string[];
}

const LEGACY_NAME = 'formatPrice';
const NEW_NAME = 'formatMoney';

function importSpecifier(from: SourceFile, ordersDir: string): string {
  const fromDir = dirname(from.getFilePath());
  // Inside the orders module, import the sibling file; outside, only the public index.
  const target = fromDir.startsWith(ordersDir)
    ? join(ordersDir, 'values.ts')
    : join(ordersDir, 'index.ts');
  const rel = relative(fromDir, target).split(sep).join('/');
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function migrateFile(
  file: SourceFile,
  legacyModules: ReadonlySet<string>,
  ordersDir: string,
): boolean {
  let changed = false;
  for (const declaration of file.getImportDeclarations()) {
    const resolved = declaration.getModuleSpecifierSourceFile()?.getFilePath();
    if (!resolved || !legacyModules.has(resolved)) continue;

    const named = declaration.getNamedImports().find((n) => n.getName() === LEGACY_NAME);
    if (!named) continue;

    const localName = named.getAliasNode()?.getText() ?? LEGACY_NAME;
    const binding = (named.getAliasNode() ?? named.getNameNode()).getSymbol();
    // Rename only identifiers bound to this import, back to front so positions stay valid.
    const usages = file
      .getDescendants()
      .filter((node) => Node.isIdentifier(node) && node.getText() === localName)
      .filter(
        (node) => node.getSymbol() === binding && !node.getFirstAncestor(Node.isImportDeclaration),
      )
      .reverse();
    for (const usage of usages) usage.replaceWithText(NEW_NAME);

    named.remove();
    if (declaration.getNamedImports().length === 0 && !declaration.getDefaultImport()) {
      declaration.remove();
    }

    const specifier = importSpecifier(file, ordersDir);
    const existing = file.getImportDeclaration((d) => d.getModuleSpecifierValue() === specifier);
    if (existing && !existing.isTypeOnly()) {
      existing.addNamedImport(NEW_NAME);
    } else {
      file.addImportDeclaration({ moduleSpecifier: specifier, namedImports: [NEW_NAME] });
    }
    changed = true;
  }
  return changed;
}

export function formatPriceToMoney(project: Project, srcDir: string): CodemodResult {
  const legacyFile = join(srcDir, 'shared', 'format-price.ts');
  const sharedIndex = join(srcDir, 'shared', 'index.ts');
  const ordersDir = join(srcDir, 'orders');
  const legacyModules = new Set([legacyFile, sharedIndex]);

  const changed: string[] = [];
  for (const file of project.getSourceFiles()) {
    if (file.getFilePath() === legacyFile) continue;
    if (migrateFile(file, legacyModules, ordersDir)) changed.push(file.getFilePath());
  }

  // Delete, don't deprecate (docs/legacy-policy.md): drop the re-export and the file.
  const index = project.getSourceFile(sharedIndex);
  const reExport = index
    ?.getExportDeclarations()
    .find((d) => d.getNamedExports().some((e) => e.getName() === LEGACY_NAME));
  if (index && reExport) {
    reExport.remove();
    if (!changed.includes(sharedIndex)) changed.push(sharedIndex);
  }
  const deleted: string[] = [];
  const legacy = project.getSourceFile(legacyFile);
  if (legacy) {
    legacy.delete();
    deleted.push(legacyFile);
  }
  return { changed, deleted };
}
