/**
 * Exhaustiveness check for discriminated unions.
 *
 * Put it in the `default` branch of a `switch` over a union's discriminant. When a
 * new variant is added and not handled, the call stops compiling, because the
 * unhandled variant is not assignable to `never`.
 */
export function assertNever(value: never, context = 'value'): never {
  throw new Error(`Unhandled ${context}: ${JSON.stringify(value)}`);
}
