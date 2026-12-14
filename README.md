# loopfun-software-factory-template

**A software factory you build from your own code.** This is a forkable web app whose quality gates are code the fork owns: types, lint rules, import boundaries, tests and checks that run in one command. A coding agent working here gets fast, deterministic answers to most questions ("is this allowed?", "did I break anything?") from tools, and saves its judgment for what tools can't decide.

It accompanies the loop.fun guide on [software factories](https://loop.fun/guide/factories), specifically the page [Guardrails in code](https://loop.fun/guide/factories/guardrails-in-code), which builds on [lauren (@poteto)'s post on concrete techniques for agent-built software](https://x.com/poteto/status/2130046873268334977).

> **Caveat, plainly:** nobody has shown how much these guardrails improve agent results. The template exists so you can measure it on your own work, with the [evals](evals/README.md). A [first run with a small model](evals/README.md#first-results-inkling-2-small) is a starting point, not an answer.

## Quick start

1. **Use this template** on GitHub (or clone it), with Node 26.14 (`.nvmrc`).
2. `npm ci`. If npm asks you to approve install scripts (on macOS, for `fsevents`), run `npm install-scripts approve fsevents` and then `npm ci` again.
3. `npx playwright install chromium`, once per Playwright version, for the `e2e` step. The dev container and CI already have it.
4. `npm run verify`

`npm run dev` starts the sample app: an orders page backed by an in-browser mock API. Replace `src/` with your own product and keep the factory around it.

## Operating the repository

What people (and agents) need to know before their first pull request:

- **Pull requests that touch a gate need the `gates-changed` label.** The gate guard in CI fails any PR that changes a quality-gate file (the list is in [`tools/gate-files.ts`](tools/gate-files.ts): lint, type, test and verify config, custom lint rules, agent hooks, workflows, goldens) or adds an escape hatch (`eslint-disable`, `@ts-expect-error`, `.skip`/`.only`). That failure is intended. If the change is deliberate, a reviewer checks the listed items and adds the label; adding or removing it re-runs the guard on its own, with no push needed. Adding a _new_ golden file is not flagged; changing, deleting or renaming one is.
- **Gate files have code owners.** [`.github/CODEOWNERS`](.github/CODEOWNERS) requires the owner's review on them. In a fork, replace the handle with your own.
- **Never weaken a gate to get green.** Fix the code. If a gate is wrong, change it in its own commit, explained, and label the PR. In Claude Code, editing a gate file asks the human first, and the agent can't finish while `verify:fast` is red ([`CLAUDE.md`](CLAUDE.md)).
- **Golden files change only on purpose.** When a task changes receipt output, run `npm run test:update-golden` and review the diff. Never update them to silence a failing test.
- **Which workflows run when.** _CI_ (`verify` plus the gate guard) runs on every push and PR. _Gate tests_ run when a gate file changes and every Monday. _Evals_ runs the model-free self-test when `evals/` or `tools/evals/` change; real-model runs are manual only (Actions → Evals → Run workflow, using the `ANTHROPIC_API_KEY` secret), see [`evals/README.md`](evals/README.md). _Mutation testing_ runs on changes to `src/orders` and never blocks.
- **Time budgets are gates too.** Each `verify` step has a budget in `tools/verify.steps.ts`: it warns above 80 % and fails above 150 %. Make a slow step faster or narrower; don't raise the budget to pass.
- **Dependencies move on Mondays.** Renovate opens grouped PRs before 6 am on Mondays: the lint, type and test toolchain together, and Playwright together with the CI image (a test fails if `@playwright/test` and the image disagree). TypeScript is held below 6.1 until typescript-eslint supports TS 7 ([ADR 0002](docs/decisions/0002-typescript-6-pin.md)).
- **Local setup.** Use Node 26.14 (`.nvmrc`; `engines` rejects others). After a Renovate bump of Playwright, run `npx playwright install chromium` again, or `e2e` fails with "Executable doesn't exist".

## How it works

```
agent edits a file ──► hook: autofix + lint that file          (Claude Code; others: npm run check:file)
agent says "done"  ──► hook: npm run verify:fast, ~5 s locally   (red: keep working)
push / PR          ──► CI: npm run verify (+ gate guard on PRs)
gates themselves   ──► npm run test:gates proves each one still fails on its violation
the whole idea     ──► npm run eval measures whether any of this helps
```

Every failing step prints **how to fix it** and the command to re-run it, and writes `.verify/report.json` for tools. [`AGENTS.md`](AGENTS.md) is the agent's entry point; [`docs/rules.md`](docs/rules.md) lists what is left to judgment and why.

## Layer map

| Layer              | Guards against                                                                           | Files                                                                                                        | `verify` step / script                                | CI job                             | Remove                                                   |
| ------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | ---------------------------------- | -------------------------------------------------------- |
| 1. Codebase shape  | illegal states, unchecked values, missed cases; hand-edited refactors                    | `src/orders`, `tsconfig.base.json`, `tools/codemods`, `tools/new-module.ts`                                  | `typecheck`; `codemod`, `new:module`                  | CI                                 | [docs](docs/removing-a-layer.md#layer-1-codebase-shape)  |
| 2. Static analysis | raw network calls, parsing outside the boundary, deep imports, dead code, silenced rules | `eslint.config.js`, `tools/eslint-rules`, `.dependency-cruiser.js`, `knip.json`, `.prettierrc.json`          | `lint`, `format`, `boundaries`, `knip`                | CI                                 | [docs](docs/removing-a-layer.md#layer-2-static-analysis) |
| 3. Testing         | broken rules, changed output, broken flows, inaccessible UI, weak tests                  | `src/**/*.test.ts(x)`, `src/testing`, `__golden__`, `e2e`, `stryker.config.json`                             | `test`, `e2e`; `mutation`                             | CI, Mutation testing               | [docs](docs/removing-a-layer.md#layer-3-testing)         |
| 4. Formal methods  | not in v1 ([Quint](https://quint-lang.org/) spec planned)                                |                                                                                                              |                                                       |                                    |                                                          |
| 5. Runtime         | bugs that only show at runtime, behaviour that needs a deploy to change                  | `src/shared/invariant.ts`, `src/ui/ErrorBoundary.tsx`, `src/flags`, `docs/runtime.md`                        | `test`, `boundaries` (`flags-only-through-src-flags`) | CI                                 | [docs](docs/removing-a-layer.md#layer-5-runtime)         |
| 6. Feedback loop   | slow or ambiguous feedback, drift between laptop and CI, stale deps                      | `tools/verify.ts`, `tools/verify.steps.ts`, `tools/agent-hooks`, `.claude`, `.devcontainer`, `renovate.json` | `build`; `verify`, `verify:fast`, `check:file`        | CI                                 | [docs](docs/removing-a-layer.md#layer-6-feedback-loop)   |
| 7. Agent judgment  | weakened gates, untested gates, unmeasured claims                                        | `AGENTS.md`, `docs/rules.md`, `tools/gate-guard.ts`, `tools/gate-tests`, `evals`, `tools/evals`              | `test:gates`, `eval`, `eval:report`                   | CI (gate guard), Gate tests, Evals | [docs](docs/removing-a-layer.md#layer-7-agent-judgment)  |

[`docs/breaking-it.md`](docs/breaking-it.md) lists, for every gate, a violation that the gate tests prove it catches. Decisions behind the tool choices are in [`docs/decisions`](docs/decisions).

## Timings

Measured on GitHub's `ubuntu-24.04` runner, December 2026: `npm run verify` 13.6 s, of which the `verify:fast` steps about 10 s; `npm run test:gates` about 33 s (4 cases at a time); `npm run eval -- --self-test` about 30 s per shard, three shards in parallel, so the Evals workflow finishes in about a minute. Budgets in `tools/verify.steps.ts` warn above 80 % and fail above 150 %.

## Versions

As of 2026-12-08. Tool choices date quickly; Renovate keeps the pins moving.

| Tool                                                | Version          |
| --------------------------------------------------- | ---------------- |
| Node                                                | 26.14.0          |
| npm                                                 | 11.21.3          |
| TypeScript (pinned below 6.1 for typescript-eslint) | 6.0.3            |
| Vite                                                | 8.4.2            |
| React                                               | 19.3.1           |
| ESLint / typescript-eslint                          | 10.16.0 / 8.75.0 |
| Prettier                                            | 3.10.2           |
| dependency-cruiser                                  | 18.9.0           |
| knip                                                | 6.53.0           |
| Vitest                                              | 5.1.2            |
| fast-check                                          | 4.11.0           |
| Playwright / axe-core                               | 1.65.2 / 4.14.1  |
| Stryker                                             | 10.1.1           |
| Zod                                                 | 4.6.7            |
| MSW                                                 | 3.0.10           |
| ts-morph                                            | 28.0.0           |

## Caveats

- **Effect sizes are unproven.** Run the evals with your agent, at least 5 trials per arm, before believing they help, or that they don't.
- **The sample app is small on purpose.** The patterns are meant to be copied into your code; the orders domain isn't.
- **Tested 2026-12-14:** a repository created with "Use this template" passed its CI unchanged, and `npm run verify` passed on a fresh macOS clone. **Not yet tested:** the dev container.
- **Formal methods** (layer 4) are planned, not built. Layer 5 has invariants and typed feature flags; tracing and HAR replay are still planned ([docs/runtime.md](docs/runtime.md)).

## License

MIT, see `LICENSE`.
