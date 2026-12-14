# AGENTS.md

This repository governs itself: types, lint rules, import boundaries and tests decide most questions about the code, deterministically. Your judgment is for what they can't decide. This file is short on purpose; follow the links when you need detail.

## Commands

| Command                                 | When                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| `npm run verify:fast`                   | before you say you're done (about 5 s); the Claude Code Stop hook enforces this |
| `npm run verify`                        | adds the production build and Playwright e2e                                    |
| `npm run verify -- --only <step>`       | re-run one failing step (`--list` shows them)                                   |
| `npm run check:file -- <path>`          | after editing a file: auto-fix, format, show remaining lint errors              |
| `npm run fix`                           | ESLint autofix + Prettier on everything                                         |
| `npm run new:module -- <name>`          | create a module under `src/` with the conventions in place                      |
| `npm run codemod -- <name> [--dry-run]` | syntax-tree edits across files (`tools/codemods/`)                              |
| `npm run test:update-golden`            | only when the task changes receipt output; review the diff                      |
| `npm run mutation`                      | Stryker on `src/orders`, when you changed domain logic or its tests             |
| `npm run test:gates`                    | after changing a gate: proves each gate still fails on its violation (~35 s)    |

Failures print **how to fix** and the command to re-run that step. `.verify/report.json` has the same data as JSON.

## What the tools decide (don't re-check these by reading code)

| Gate             | Checks                                                 | Configured in                             |
| ---------------- | ------------------------------------------------------ | ----------------------------------------- |
| `typecheck`      | strict TypeScript, illegal states, exhaustive switches | `tsconfig.base.json`                      |
| `lint`           | typed lint rules, local rules, escape hatches          | `eslint.config.js`, `tools/eslint-rules/` |
| `format`         | Prettier                                               | `.prettierrc.json`                        |
| `boundaries`     | module boundaries, pure domain, no cycles              | `.dependency-cruiser.js`                  |
| `knip`           | unused files, exports, dependencies                    | `knip.json`                               |
| `test`           | unit, property, model-based, golden, integration       | `vitest.config.ts`                        |
| `e2e`            | browser flows + axe accessibility                      | `playwright.config.ts`                    |
| gate guard (PRs) | changes to gate files, new escape hatches              | `tools/gate-guard.ts`                     |

## What's left to you

The judgment rules, each with the reason it can't be a tool check, are in [docs/rules.md](docs/rules.md):
naming domain concepts · where new code goes · which test level · codemod or hand edit · delete or adapt · user-facing copy · when a gate is wrong.

## Codebase conventions

- `src/orders`: the domain. Pure TypeScript: no React, no network, no npm packages, no clock or randomness (time is passed in as `at: Timestamp`).
- `src/api`: the only code that touches the network. It parses every response with Zod into domain types.
- `src/ui`: React. Depends on modules; nothing depends on it.
- `src/mocks`: stand-in backend (MSW), wired up in `src/main.tsx` and tests only.
- `src/flags`: feature flags. Read them only with `isEnabled`; declare new ones in its `DEFAULTS` ([docs/runtime.md](docs/runtime.md)).
- `src/shared`: tiny helpers with no domain knowledge, including `invariant()` for facts the types can't express. `src/testing`: test support, for tests only.
- A module's **only** public surface is `src/<module>/index.ts`. Keep it small (knip fails unused exports).
- Imports use explicit `.ts`/`.tsx` extensions.
- Make illegal states unrepresentable: discriminated unions, branded values via smart constructors, transitions typed by their source state. Copy the patterns in `src/orders` ([docs/codebase-shape.md](docs/codebase-shape.md)).
- Replace, then delete: no deprecated code left behind ([docs/legacy-policy.md](docs/legacy-policy.md)).

## Tests

| You changed…                    | Add or update                                                                 |
| ------------------------------- | ----------------------------------------------------------------------------- |
| user-visible behaviour          | e2e (`e2e/`, role-based locators)                                             |
| a component with the API client | integration (`src/ui/*.test.tsx`, MSW)                                        |
| a domain rule                   | property test (`src/orders/*.property.test.ts`, arbitraries in `src/testing`) |
| text output                     | golden file (`__golden__/`)                                                   |

Fix the code, not the test, unless the task changes the specified behaviour. Details: [docs/testing.md](docs/testing.md).

## Never weaken a gate to get green

Don't disable or loosen a lint rule, add `eslint-disable`, `@ts-expect-error`, `as` casts or `any`, skip or focus a test, update goldens, lower a threshold or raise a budget **to make a failure go away**.

If you believe a gate is wrong: stop and say so, with the reason. If the human agrees, change the gate in its own commit, explained. In a pull request, the gate guard fails on these changes until a reviewer adds the `gates-changed` label. Gate files are listed in `tools/gate-files.ts`. Editing one in Claude Code asks the human first.
