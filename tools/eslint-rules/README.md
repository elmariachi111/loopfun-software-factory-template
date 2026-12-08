# Local ESLint rules

Rules specific to this codebase, registered as `local/*` in `eslint.config.js`. Each one has RuleTester tests (`rules.test.ts`), and a test checks that every message says how to fix the problem, because agents act on error messages.

**Before writing a custom rule, check whether a built-in rule can do it.** This repo uses built-in rules where they are enough:

- `no-restricted-imports` keeps `zod` inside `src/api` (parse at the boundary);
- `no-restricted-syntax` bans `Date.now()`, `new Date()` and `Math.random()` in `src/orders` (a deterministic domain).

Custom rules are for what configuration can't express.

## no-raw-fetch

**Scope:** `src/**` except `src/api/**`.

Network access goes only through `src/api`, so every response is parsed into domain types before the rest of the app sees it. The rule flags global `fetch()`, `window.fetch()` and `globalThis.fetch()`, `new XMLHttpRequest()`, `new WebSocket()` and `new EventSource()`, and imports of HTTP client packages. A local function named `fetch` is fine.

**Fix:** add a function to `src/api/client.ts` that calls the endpoint and parses the response, then call that function.

## no-order-literal-outside-domain

**Scope:** `src/**` except `src/orders/**`. Type-aware.

An object literal whose contextual type is a domain `Order` (or one of its variants) is only allowed inside `src/orders`. Elsewhere, orders come from the domain's constructors and transitions, so invariants such as "a paid order's `amountPaid` equals its total" cannot be skipped. This rule asks the type checker what type a literal is used as, which a pattern-based linter cannot do (see ADR 0003).

**Fix:** use `createDraft`, `addLine`, `place`, `pay`, `ship` or `applyAction` from `src/orders/index.ts`. Untrusted data goes through `src/api`'s parsers.

## Rules that keep gates from being silenced

These are configured in `eslint.config.js` rather than written here, and they matter for agents:

| Rule                                                     | Effect                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------ |
| `linterOptions.reportUnusedDisableDirectives: "error"`   | stale `eslint-disable` comments fail                                     |
| `@eslint-community/eslint-comments/require-description`  | every `eslint-disable` needs a `-- reason`                               |
| `@eslint-community/eslint-comments/no-unlimited-disable` | no blanket `/* eslint-disable */`                                        |
| `@typescript-eslint/ban-ts-comment`                      | no `@ts-ignore` or `@ts-nocheck`; `@ts-expect-error` needs a description |
| `@typescript-eslint/no-deprecated`                       | nothing marked `@deprecated` may be used (docs/legacy-policy.md)         |
| `vitest/no-focused-tests`, `vitest/no-disabled-tests`    | no `.only` or `.skip` committed                                          |

The gate guard (`tools/gate-guard.ts`) additionally flags any _new_ disable comment in a pull request.
