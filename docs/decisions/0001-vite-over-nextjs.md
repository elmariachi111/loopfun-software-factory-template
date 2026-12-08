# 0001: Vite + React for the sample app, not Next.js

## Context

The sample app exists to exercise the guardrail layers. Almost nothing in those layers depends on the framework: types, lint rules, import boundaries, tests, `verify`, the gate guard and the evals work the same either way. Next.js adds server vs. client components, route handlers, caching and more build modes. Each would need its own rules before the core layers are proven, and each slows the build and e2e loop that the `verify:fast` budget depends on.

## Decision

Vite 8 + React 19, a single-page app. An in-browser mock API (MSW) stands in for a backend, so there is still a real network boundary to guard.

## Consequences

- The framework-specific code is kept thin: `src/main.tsx` and `src/ui/`. The domain (`src/orders`) and the API client (`src/api`) are plain TypeScript.
- No server-side rendering examples.

## Revisit when

Forks ask for SSR or server components. A Next.js variant would be a good showcase for boundary rules such as "server-only code is never imported by client components".
