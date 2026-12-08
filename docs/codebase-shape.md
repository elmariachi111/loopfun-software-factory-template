# Layer 1: codebase shape

> The right thing is the easy thing: shape the code so that illegal states and wrong patterns are hard to write at all.

The cheapest guardrail is one an agent never trips over, because the wrong code doesn't compile. The sample domain in `src/orders` shows the patterns. Copy them.

## Compiler settings (`tsconfig.base.json`)

| Flag                                              | What it catches                                                                                       |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `strict`                                          | the baseline: `null` checks, no implicit `any`, …                                                     |
| `noUncheckedIndexedAccess`                        | `arr[0]` is `T \| undefined`, so empty arrays are handled                                             |
| `exactOptionalPropertyTypes`                      | `{ x?: string }` does not accept `x: undefined`                                                       |
| `noImplicitReturns`, `noFallthroughCasesInSwitch` | missing branches                                                                                      |
| `noPropertyAccessFromIndexSignature`              | `env.PATH` must be `env['PATH']`: visibly a lookup that can fail                                      |
| `noUnusedLocals`, `noUnusedParameters`            | dead code inside a file (knip handles it across files)                                                |
| `erasableSyntaxOnly`                              | no `enum`, `namespace` or parameter properties: use unions, and Node can run the `.ts` tools directly |
| `verbatimModuleSyntax`                            | type-only imports are written as such                                                                 |

## Illegal states are unrepresentable

**Discriminated unions.** `Order` is a union on `status`. Each variant has exactly the fields that exist in that state: a `DraftOrder` has no `paidAt`, and a `PlacedOrder` always has at least one line (`NonEmptyArray<OrderLine>`).

**Transitions typed by their source state.** `pay(order: PlacedOrder): PaidOrder` and `ship(order: PaidOrder): ShippedOrder`. Shipping an unpaid order is a compile error, not a runtime check:

```ts
ship(placedOrder, at);
// error: Argument of type 'PlacedOrder' is not assignable to parameter of type 'PaidOrder'.
```

When the action is only known at runtime (a button click, an API call), `applyAction(order, action, at)` dispatches to the typed transitions and throws `TransitionError` for anything else.

**Exhaustive switches.** Every `switch` over a union ends in `default: return assertNever(x)`. Add a new status and every switch that doesn't handle it stops compiling.

**Branded types.** `OrderId`, `CustomerId`, `Sku`, `Money` (integer cents, never negative), `Quantity` (positive integer) and `Timestamp` (ISO UTC) are branded primitives. A plain `string` is not an `OrderId`. Each brand has:

- a type guard, `isOrderId(value: unknown): value is OrderId`, used by parsers; and
- a smart constructor, `orderId(raw)`, which throws `RangeError` on invalid input, for code that already knows the value is valid.

That is the closest TypeScript gets to refinement types.

**Parse, don't validate, at the boundary.** `src/api` turns JSON into domain types with Zod schemas built from the domain's own type guards. Code past the boundary never sees `unknown` or raw JSON.

**Determinism.** The domain never reads the clock or random numbers. Time is passed in (`at: Timestamp`), which is what makes the property tests in layer 3 possible.

## Deep modules, clear boundaries

```
src/
  orders/   domain: pure TypeScript, no React, no network
  api/      the only code that touches the network; parses responses
  ui/       React components
  mocks/    stand-in backend (MSW); delete when you have a real API
  shared/   tiny helpers with no domain knowledge
```

- `src/<module>/index.ts` is a module's **only** public surface. Everything else in the folder is private. Layer 2 enforces this with dependency-cruiser.
- New module: `npm run new:module -- <name>`. The generator scaffolds the folder, `index.ts`, a test and a README with the conventions already applied.

## Codemods

When a change follows the syntax tree (call sites, imports, renames across files), write a codemod instead of editing by hand or with find-and-replace. See [`tools/codemods/README.md`](../tools/codemods/README.md).

## Legacy code

Delete it; don't deprecate it. See [legacy-policy.md](legacy-policy.md).
