// Minimal stand-in for the real domain types, used by the rule tests.
export interface DraftOrder {
  readonly id: string;
  readonly status: 'draft';
}
export interface PaidOrder {
  readonly id: string;
  readonly status: 'paid';
  readonly amountPaid: number;
}
export type Order = DraftOrder | PaidOrder;
