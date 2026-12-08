// Scaffolds a new module under src/ with the conventions already in place.
// Usage: npm run new:module -- <kebab-case-name>
//
// A script instead of an agent skill: the right shape every time, at zero tokens.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const name = process.argv[2];

if (!name || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) {
  console.error(
    'Usage: npm run new:module -- <kebab-case-name>   e.g. npm run new:module -- invoices',
  );
  process.exit(2);
}

const dir = join(ROOT, 'src', name);
if (existsSync(dir)) {
  console.error(`src/${name} already exists.`);
  process.exit(1);
}

const pascal = name.replace(/(?:^|-)([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const fn = `describe${pascal}`;

const files: Record<string, string> = {
  'index.ts': `// Public surface of the ${name} module. Code outside src/${name} imports only from here.
export { ${fn} } from './${name}.ts';
`,
  [`${name}.ts`]: `// Replace this placeholder with the module's first real function.
export function ${fn}(): string {
  return '${name}';
}
`,
  [`${name}.test.ts`]: `import { expect, test } from 'vitest';
import { ${fn} } from './index.ts';

test('${name} module is wired up', () => {
  expect(${fn}()).toBe('${name}');
});
`,
  'README.md': `# ${name}

What this module owns, in one or two sentences.

- **Public surface:** \`index.ts\`. Everything else in this folder is private.
- **May import:** \`src/shared\` and other modules' \`index.ts\`.
- **Must not import:** \`src/ui\` (UI depends on modules, not the other way round).
`,
};

mkdirSync(dir, { recursive: true });
for (const [file, content] of Object.entries(files)) {
  writeFileSync(join(dir, file), content);
  console.log(`created  src/${name}/${file}`);
}
console.log(
  `\nNext: import from 'src/${name}/index.ts' where you need it, then run npm run verify.`,
);
