# Judgment rules: what no tool decides

Everything a tool can decide is decided by a tool (see the gate table in `AGENTS.md`). This file lists what remains for an agent's or a reviewer's judgment, each with the reason it can't be a deterministic check.

**Policy: this file should shrink.** When a rule becomes checkable (a lint rule, a type, a script or a test), implement the check and delete the entry. A new entry needs a reason it can't be a tool check.

| Rule                                                           | Why it can't be a tool check                                                   | Could it become one?                                                      |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| [Name domain concepts after the business](#naming)             | Whether a name matches how the business talks is a semantic question           | Partly: a glossary file plus a spell-check-style lint for banned synonyms |
| [Put new code in the module that owns the concept](#placement) | Ownership is a design decision; tools only see the imports that result from it | Partly: dependency-cruiser already rejects the worst placements           |
| [Pick the test level by what changed](#test-level)             | Needs to know _what the change means_ to a user                                | No                                                                        |
| [Use a codemod for syntax-tree-wide edits](#codemods)          | Whether an edit is "mechanical and repeated" depends on the task               | No                                                                        |
| [Delete rather than adapt when replacing](#delete)             | Whether old behaviour is still needed is a product question                    | Partly: knip and `no-deprecated` catch the leftovers                      |
| [Write user-facing copy for the user](#copy)                   | Tone, clarity and domain vocabulary are judgment                               | Partly: axe checks accessible names                                       |
| [Challenge a gate instead of working around it](#gates)        | Deciding a gate is _wrong_ is exactly what can't be automated                  | The gate guard makes the _workaround_ visible                             |

## Naming

Use the words the business uses (`order`, `place`, `cancel`), not technical stand-ins (`record`, `submit`, `remove`). A new concept gets a branded type or a union variant in its module, named once and used everywhere.

## Placement

Ask "which module owns this concept?" before "where is it convenient?". Domain rules belong in `src/orders` (or a new module via `npm run new:module`), network access in `src/api`, rendering in `src/ui`. If code wants to cross a boundary, that's a sign it belongs on the other side.

## Test level

User-visible behaviour gets an e2e test, a domain rule gets a property test, text output gets a golden file (table in `docs/testing.md`). Don't unit-test React components in isolation, and don't add an e2e test for pure logic.

## Codemods

If the same syntactic change touches more than a handful of call sites, or will recur, write a codemod with fixtures (`tools/codemods/README.md`). It is cheaper and more reliable than editing each file.

## Delete

When replacing an API, migrate every caller in the same change and delete the old one ([legacy-policy.md](legacy-policy.md)). Keep old behaviour only if the task says it is still needed.

## Copy

Button labels, errors and empty states are written for the user and use the domain's words. Every interactive element's accessible name must contain its visible text (axe enforces this).

## Gates

If a gate blocks a change you believe is correct, stop and explain why the gate is wrong. Don't edit the gate, add a disable comment or skip a test. If a human agrees, change the gate in its own commit; in a PR, the `gates-changed` label marks that deliberate change for review.
