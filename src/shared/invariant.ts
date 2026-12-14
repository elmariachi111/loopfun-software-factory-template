/** Thrown when an internal invariant does not hold: a bug, not bad input. */
export class InvariantError extends Error {
  override readonly name = 'InvariantError';
}

/**
 * States something the code relies on and the types can't express. If it is false,
 * continuing would corrupt state, so it throws, in production too (docs/runtime.md).
 *
 * Name the invariant in `message`, as a sentence that is true when the code is
 * correct: `invariant(updated.id === order.id, 'an action returns the order it was applied to')`.
 * Untrusted input is not an invariant: parse it in src/api instead.
 */
export function invariant(condition: boolean, message: string): asserts condition {
  if (!condition) throw new InvariantError(`Invariant violated: ${message}`);
}
