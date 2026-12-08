# loopfun-software-factory-template

A forkable starter for web apps whose codebase **governs itself**: guardrails live in code you own, so coding agents get fast, deterministic feedback instead of relying on model judgment.

Based on [lauren (@poteto)'s post on concrete techniques for agent-built software](https://x.com/poteto/status/2130046873268334977) and the loop.fun guide page [Guardrails in code](https://loop.fun/guide/factories/guardrails-in-code).

> **Status: scaffolding.** The layers are specified in the issue tracker and not implemented yet. Nothing here is proven to improve agent outcomes; the template aims to make that measurable.

## Layers

1. Codebase shape (types, boundaries, codemods)
2. Static analysis (lint, import boundaries, dead code)
3. Testing (e2e, property-based, mutation)
4. Formal methods (optional examples)
5. Runtime (assertions, tracing, flags)
6. Feedback loop (one `verify` command, CI, hermetic dev environment)
7. Agent judgment (AGENTS.md, rules, evals)

Each layer is meant to be modular: delete the ones you don't want.

## License

MIT, see `LICENSE`.
