# Removing a layer

Every layer is optional. Removing one is a deliberate change to the gates, so do it in its own commit and explain why (in a PR, the gate guard asks for the `gates-changed` label).

## The procedure

1. Delete the files and config listed for the layer below.
2. Run `npm run verify`. **knip lists what you missed**: dependencies, scripts' files and exports that nothing uses any more. Uninstall or delete each one until it is green.
3. Run `npm run test:gates`. Cases for the removed gate now fail, either with "the violation was not caught" or "case error: expected exactly one occurrence". Delete those cases (or point them at a gate you kept), then run `npm run docs:breaking-it`.
4. Cut the lines about the layer from `AGENTS.md`, and from the `README.md` layer map.

Steps 1–3 were tried for removing layer 2's custom lint rules and layer 3's mutation testing: knip flagged `@typescript-eslint/rule-tester` and `@typescript-eslint/utils`; the gate tests flagged `fetch-outside-api` and `pr-turns-off-a-rule`; after those, `verify` and `test:gates` were green.

## Layer 1: Codebase shape

The types themselves are the sample app's design; replace `src/` with your own code rather than "removing" them. Keep the `typecheck` step: everything else builds on it.

- Codemods: `tools/codemods/`, the `codemod` script, and `ts-morph` (knip reports it).
- Module scaffolding: `tools/new-module.ts` and the `new:module` script.
- Docs: `docs/codebase-shape.md`, `docs/legacy-policy.md`.
- Gate tests: `tools/gate-tests/cases/l1-types.ts` targets the sample domain. Rewrite its cases for your own types.

## Layer 2: Static analysis

| Part               | Delete                                                                                                             | Then                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Custom lint rules  | `tools/eslint-rules/`; in `eslint.config.js` the `local` import, `{ plugins: { local } }` and every `local/…` rule | uninstall `@typescript-eslint/rule-tester`, `@typescript-eslint/utils`                                                                          |
| Import boundaries  | `.dependency-cruiser.js`; the `boundaries` step in `tools/verify.steps.ts`; the `boundaries` and `graph` scripts   | uninstall `dependency-cruiser`; delete the `deep-import`, `react-in-domain` gate cases                                                          |
| Dead code          | `knip.json`; the `knip` step; the `knip` script                                                                    | uninstall `knip`; delete the `unused-export` case. Without knip, step 2 of the procedure no longer finds leftovers for you, so remove knip last |
| Escape-hatch rules | the `comments` config and `@eslint-community/eslint-comments/*` rules in `eslint.config.js`                        | uninstall the plugin; delete the `undescribed-eslint-disable` case                                                                              |

## Layer 3: Testing

- **Mutation testing:** `stryker.config.json`, `.github/workflows/mutation.yml`, the `mutation` script, the `@stryker-mutator/*` packages, and `.stryker-tmp/` and `reports/` in `.gitignore`. No gate test depends on it.
- **End-to-end tests:** `e2e/`, `playwright.config.ts`, the `e2e` step, the `e2e` script, `@playwright/test` and `@axe-core/playwright`, the `container:` image in `.github/workflows/ci.yml` and `evals.yml` (jobs then run on the plain runner), `tools/playwright-image.test.ts`, and the image in `.devcontainer/devcontainer.json`.
- **Property and model-based tests:** `src/testing/`, `src/**/*.property.test.ts` and `fast-check`. The `wrong-available-actions` case depends on them.
- **Golden files:** `__golden__/` directories, the tests that read them, the `test:update-golden` script, and the `changed-receipt` case.

## Layer 4: Formal methods

Not built yet, so there's nothing to remove (see the issue tracker).

## Layer 5: Runtime

- **Feature flags:** `src/flags/`, its import and the `isEnabled` call in `src/ui/OrdersPage.tsx`, `setFlags` in `src/ui/runtime.test.tsx`, the `@openfeature/web-sdk` package, the `flags-only-through-src-flags` rule in `.dependency-cruiser.js`, and the `openfeature-outside-flags` and `unknown-flag` gate cases (`tools/gate-tests/cases/l5-runtime.ts`).
- **Invariants:** `src/shared/invariant.ts` and its test, its export in `src/shared/index.ts`, the `invariant` call and `bug` state in `OrdersPage`, and `src/ui/ErrorBoundary.tsx` with its use in `App.tsx`. Then delete `src/ui/runtime.test.tsx`. Keep `assertNever`: the domain uses it.
- **Docs:** `docs/runtime.md`.

## Layer 6: Feedback loop

Keep `npm run verify` (`tools/verify.ts`, `tools/verify.steps.ts`) and `.github/workflows/ci.yml`: every other layer reports through them.

- **Agent hooks:** `.claude/settings.json`, `tools/agent-hooks/` and the `check:file` script, plus the "Claude Code specifics" section of `CLAUDE.md`. `tools/gate-files.ts` stays while the gate guard uses it.
- **Dev container:** `.devcontainer/`.
- **Dependency updates:** `renovate.json`.
- **Time budgets:** set `budgets` in `tools/verify.steps.ts` high rather than deleting the check, so a slow step still shows in the table.

## Layer 7: Agent judgment

- **Instructions:** `AGENTS.md`, `CLAUDE.md`, `docs/rules.md`, `docs/review-checklist.md`.
- **Gate guard:** `tools/gate-guard.ts` and its test, the `gate-guard` job in `.github/workflows/ci.yml`, `.github/CODEOWNERS`, the `gates-changed` label, and the `pr-*` gate cases. Also delete `tools/gate-files.ts` if the agent hooks are gone.
- **Gate tests:** `tools/gate-tests/`, `.github/workflows/gate-tests.yml`, the `test:gates` and `docs:breaking-it` scripts, `docs/breaking-it.md`.
- **Evals:** `evals/`, `tools/evals/`, `.github/workflows/evals.yml`, the `eval` and `eval:report` scripts, the `evals/tasks` ignores in `eslint.config.js` and `knip.json`, and `evals/results/` in `.gitignore`. Delete `tools/workspace.ts` once both the gate tests and the evals are gone.
