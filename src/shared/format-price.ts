/**
 * Formats an amount in cents as a currency string.
 *
 * @deprecated Legacy helper that takes untyped cents. Use `formatMoney` from the orders module.
 */
export function formatPrice(cents: number): string {
  return `€${(cents / 100).toFixed(2)}`;
}
