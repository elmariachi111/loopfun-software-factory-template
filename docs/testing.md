# Layer 3: testing

> Check behaviour on examples. Prefer tests that exercise real seams, and treat flakiness as a failure rather than noise.

## Which test for which change

| You changed…                             | Add or update…                                    | Lives in                        | Runs in                      |
| ---------------------------------------- | ------------------------------------------------- | ------------------------------- | ---------------------------- |
| user-visible behaviour                   | an **e2e** test (Playwright, role-based locators) | `e2e/*.spec.ts`                 | `verify` (not `verify:fast`) |
| a component together with the API client | an **integration** test (Testing Library + MSW)   | `src/ui/*.test.tsx`             | `verify:fast`                |
| a domain rule or invariant               | a **property** test (fast-check)                  | `src/orders/*.property.test.ts` | `verify:fast`                |
| text output (receipts, exports)          | a **golden** file                                 | `src/orders/__golden__/`        | `verify:fast`                |
| a pure helper with tricky edges          | a **unit** test (table of cases)                  | next to the code                | `verify:fast`                |

E2E is the default for anything a user sees. Unit tests are for pure logic only. Don't unit-test React components in isolation.

## Commands

```bash
npm run verify:fast          # everything except e2e
npm run e2e                  # Playwright only (builds first)
npx vitest run <path>        # one test file
npm run test:update-golden   # rewrite golden files; only when the task changes the output
npm run mutation             # Stryker, incremental (not part of verify)
```

## Property-based tests

`src/testing/arbitraries.ts` generates orders by running random sequences of _allowed_ actions through the real domain functions, so every generated order is one the app could actually produce. Only test files may import `src/testing` (dependency-cruiser enforces this).

The orders module has:

- **invariants:** totals are valid `Money` and equal the sum of the lines; transitions never change identity, customer or lines; a paid order paid exactly its total; any action outside `availableActions` throws `TransitionError`;
- **a model-based test:** random command sequences (`fc.commands`) run against the real state machine and against a ten-line model of it. Any disagreement is a bug in one of them;
- **boundary fuzzing** (`src/api/schemas.test.ts`): for _any_ input, the parsers return an order or throw a `ZodError`, never anything else. Every reachable order also round-trips through JSON.

**When a property fails**, fast-check prints the shrunk counterexample and a seed:

```
Property failed after 12 tests
{ seed: -1819912307, path: "11:0:1", endOnFailure: true }
Counterexample: [...]
```

To replay exactly that case, pass the seed and path: `fc.assert(property, { seed: -1819912307, path: '11:0:1' })`. Remove them before committing.

## Golden tests

`src/orders/receipt.test.ts` pins the receipt text for each order state in `__golden__/receipt-*.txt`, readable files rather than inline snapshots. If you change the receipt format on purpose, run `npm run test:update-golden` and review the diff. In a pull request, the gate guard flags changed, deleted or renamed goldens so a reviewer sees them. A new golden file (new output, such as a new order state) is not flagged: it adds a check and loosens none.

## End-to-end tests

- **Locators:** role-based only (`getByRole`, `getByLabel`). Raw CSS locators are a lint error.
- **Accessibility:** `@axe-core/playwright` scans the page. It has already caught one real bug: a toggle whose visible text wasn't part of its accessible name.
- **Flakiness:** CI runs with one retry and `failOnFlakyTests`. A test that only passes on retry fails the run, because a flaky signal is worthless to an agent.
- **Failures:** on failure, Playwright keeps a trace. Open it with `npx playwright show-trace <file>`.

## Mutation testing

[Stryker](https://stryker-mutator.io) mutates `src/orders` (flips conditions, empties strings, removes calls) and checks that some test fails for each mutant. The mutation score tells you whether the tests _check_ behaviour, not just _run_ it. Coverage can't tell those apart.

- Runs incrementally, so only changed code and tests are re-mutated. The first run takes about a minute; later runs take seconds.
- Runs in its own CI job, not in `verify`. It is **non-blocking for now**: thresholds are `high: 80, low: 60, break: null`. Once the score is stable, set `break` to fail CI below a floor.
- Budget: ≤ 3 minutes in CI. If it gets slower, narrow `mutate` rather than raise the budget.
- Its first run found that the branded-value guards in `values.ts` were only tested indirectly (54 %). Adding `values.test.ts` raised the module's score from 77 % to 87 %.
