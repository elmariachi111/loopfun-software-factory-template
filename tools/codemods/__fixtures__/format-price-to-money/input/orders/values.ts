export type Money = number & { readonly __brand: 'Money' };

export function formatMoney(amount: Money): string {
  return `€${(amount / 100).toFixed(2)}`;
}
