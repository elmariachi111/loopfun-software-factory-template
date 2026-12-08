# 0002: Pin TypeScript 6.0, not 7

## Context

TypeScript 7.0 (the Go port, roughly 10x faster) went stable in July 2026, but it has no programmatic API until 7.1. typescript-eslint's peer range stops below 6.1, and it needs that API for type-aware lint rules. ts-morph (codemods) and dependency-cruiser also use the compiler API.

## Decision

Pin `typescript` to 6.0.x.

## Consequences

Type-checking is slower than it could be. If `tsc` ever dominates `verify:fast`, add TypeScript 7 under an npm alias for `tsc --noEmit` only, and keep 6.0 for the tools that need the API.

## Revisit when

typescript-eslint ships TypeScript 7 support.
