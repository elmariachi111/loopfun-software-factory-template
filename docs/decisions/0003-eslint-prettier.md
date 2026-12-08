# 0003: ESLint + Prettier, not Biome

## Context

The template's custom lint rules need type information (for example, "an object literal typed as `Order` outside the orders module"). Biome 2 has plugins, but GritQL rules match syntax patterns only and cannot use types. Oxlint has type-aware linting via tsgolint, but its JS plugins (for custom rules) are alpha and cannot be type-aware.

## Decision

ESLint 10 (flat config) with typescript-eslint, plus Prettier for formatting. `eslint-config-prettier` turns off rules that conflict with the formatter.

## Consequences

Linting is slower than with a Rust linter. Agents and most developers already know this stack.

## Revisit when

Lint time dominates `verify:fast`. Then move the built-in rules to Oxlint (type-aware) and keep ESLint only for the custom rules.
