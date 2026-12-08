# Codemods

Programs that edit the syntax tree, written with [ts-morph](https://ts-morph.com).

```bash
npm run codemod -- <name> --dry-run   # list the files it would change
npm run codemod -- <name>             # apply
npm run fix && npm run verify         # format, then let the gates check the result
```

## When to prefer a codemod over find-and-replace

| Use a codemod when…                                                         | Find-and-replace is fine when…                    |
| --------------------------------------------------------------------------- | ------------------------------------------------- |
| the change depends on what a name _refers to_ (imports, aliases, shadowing) | the text is unambiguous (prose, config keys, CSS) |
| imports must be added, removed or rewritten per file                        | only a handful of occurrences, all in one file    |
| the same change will be needed again, or in forks                           | it's a one-off                                    |
| the old API should be deleted afterwards                                    |                                                   |

A codemod is also cheaper for an agent than editing 40 files one by one: one deterministic run, then `verify`.

## Writing one

1. Add `tools/codemods/<name>.ts` exporting `(project, srcDir) => { changed, deleted }`.
2. Register it in `tools/codemods/run.ts`.
3. Add golden fixtures in `__fixtures__/<name>/{input,expected}` and a test that runs the codemod in memory and compares. See `format-price-to-money.test.ts`.

## Available codemods

| Name                    | What it does                                                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format-price-to-money` | Replaces the legacy `formatPrice(cents)` from `src/shared` with `formatMoney(amount: Money)` from `src/orders`, rewrites imports, and deletes the legacy helper. Already applied; kept as the worked example. |
