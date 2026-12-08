declare const brand: unique symbol;

/**
 * A nominal ("branded") type: `Brand<string, 'OrderId'>` is a string at runtime
 * but is not assignable from a plain `string` at compile time.
 *
 * Only a module's smart constructor (e.g. `orderId()`) should produce a branded value.
 * That is TypeScript's closest equivalent to a refinement type.
 */
export type Brand<T, B extends string> = T & { readonly [brand]: B };
