# Legacy policy: delete, don't deprecate

Agents learn from the code around them. A deprecated helper that is still called somewhere looks like a pattern worth copying, and the agent will copy it.

So:

1. **When you replace an API, migrate every caller in the same change, then delete the old API.** If the migration follows the syntax tree, write a codemod (`tools/codemods/`). The first codemod in this repo did exactly that: it replaced the untyped `formatPrice(cents)` with `formatMoney(amount: Money)` and deleted the old helper.
2. **No `@deprecated` APIs that stay in use.** Layer 2 makes using anything marked `@deprecated` a lint error (`@typescript-eslint/no-deprecated`), so a deprecation forces the migration.
3. **No dead code.** Layer 2 runs knip: unused files, exports and dependencies fail `verify`.
4. **No commented-out code.** Git remembers it.

Exception: a public API that external consumers depend on (a published package, an HTTP API). Version it instead. This template has none.
