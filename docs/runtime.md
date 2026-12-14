# Runtime (layer 5)

The other layers check the code before it runs. This one checks things while it runs: invariants the types can't express, and feature flags that change behaviour without a deploy. It is optional; [removing it](removing-a-layer.md#layer-5-runtime) leaves `verify` green.

## Invariants

`invariant(condition, message)` from `src/shared` states something the code relies on. `assertNever` (same module) is its compile-time sibling for exhaustive `switch`es.

```ts
invariant(updated.id === order.id, 'an action returns the order it was applied to');
```

Write `message` as a sentence that is true when the code is correct; the error reads `Invariant violated: <message>`.

**What is an invariant.** A fact that holds unless there is a bug: in our code, or in a system we trust. Untrusted input is not an invariant. Data from the network is parsed with Zod in `src/api`, which is runtime verification at the boundary; invariants cover what's inside it. If the types can express the fact (a discriminated union, a branded value), prefer the types.

**Policy: throw, everywhere.**

- **Development and tests:** the `InvariantError` propagates with its full message. Tests fail; the dev server's error boundary shows the message.
- **Production:** still throw. A broken correctness invariant means the state is already wrong, and continuing could make it worse (ship an unpaid order, show another customer's data). The `ErrorBoundary` in `src/ui` catches it, reports it through `onError` (the sample calls the browser's `reportError`, which fires a window `error` event your telemetry can collect), and shows users a generic message instead of internals. `src/ui/runtime.test.tsx` covers this.
- Errors thrown in event handlers or effects don't reach React error boundaries on their own; rethrow them during render, as `OrdersPage` does with its `bug` state.

**The alternative, log and continue.** Reasonable for non-critical UI invariants, where the worst case is a cosmetic glitch: a tooltip that measures a negative width, a list that's sorted slightly wrong. Report the violation and carry on. Never for money, order state, permissions or anything persisted.

## Feature flags

Flags go through [OpenFeature](https://openfeature.dev/), the vendor-neutral standard, with its in-memory provider. Only `src/flags` imports OpenFeature (dependency-cruiser rule `flags-only-through-src-flags`); the rest of the app calls `isEnabled`:

```ts
import { isEnabled } from '../flags/index.ts';

const showReceipts = isEnabled('order-receipts');
```

Every flag is declared once, with its default, in `DEFAULTS` in `src/flags/flags.ts`. A key that isn't declared is a type error, so a typo can't silently return the default. The sample's one flag, `order-receipts`, shows the receipt column; tests turn it off with `setFlags`.

**Swapping the vendor.** Replace `TypedInMemoryProvider` with your vendor's OpenFeature provider (LaunchDarkly, Flagsmith, Unleash, flagd and others publish one) in `src/flags/flags.ts`. Call sites don't change. Keep `DEFAULTS`: it is what the app does when the vendor is unreachable.

**Removing a flag.** Once it's fully on, delete it from `DEFAULTS`; the type checker lists every call site to clean up ([legacy policy](legacy-policy.md): no dead flags).

## Canary releases

Not built; the pattern, for when a fork has real traffic:

1. **Roll out by percentage.** Put the new code path behind a flag and turn it on for 1 %, then 5 %, 25 %, 50 %, 100 % of users. With OpenFeature, the provider decides, from an evaluation context that carries a stable user id, so a user stays in the same group.
2. **Watch, at each step, for long enough to see real traffic:** error rate (including reported invariant violations), latency, and one business metric the change could hurt (orders paid, for example). Compare the flag's on and off groups, not before and after.
3. **Roll back by turning the flag off.** That's the point of the flag: no deploy, seconds instead of minutes. Decide the rollback threshold before you start, not while watching the graph.
4. **Clean up.** At 100 % and stable, delete the flag and the old path.

## Not built yet

From [issue #12](https://github.com/elmariachi111/loopfun-software-factory-template/issues/12): OpenTelemetry tracing to a local Jaeger with an agent-readable `npm run traces`, and recorded HAR replay for e2e tests. Further reading only: deterministic simulation testing (FoundationDB, Antithesis) and full session record and replay.
