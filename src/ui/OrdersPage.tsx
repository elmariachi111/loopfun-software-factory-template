import { useEffect, useState } from 'react';
import { listOrders, performOrderAction } from '../api/index.ts';
import { isEnabled } from '../flags/index.ts';
import {
  availableActions,
  formatMoney,
  formatReceipt,
  orderTotal,
  type Order,
  type OrderAction,
  type OrderActionType,
} from '../orders/index.ts';
import { invariant, InvariantError } from '../shared/index.ts';

type PageState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ready'; readonly orders: readonly Order[] };

const ACTION_LABELS: Record<OrderActionType, string> = {
  place: 'Place',
  pay: 'Pay',
  ship: 'Ship',
  cancel: 'Cancel',
};

function toAction(type: OrderActionType): OrderAction {
  return type === 'cancel' ? { type, reason: 'customer-request' } : { type };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function OrdersPage() {
  const [state, setState] = useState<PageState>({ kind: 'loading' });
  const [actionError, setActionError] = useState<string | null>(null);
  // A broken invariant is a bug: rethrow it during render so the ErrorBoundary handles it.
  const [bug, setBug] = useState<InvariantError | null>(null);
  if (bug) throw bug;
  const showReceipts = isEnabled('order-receipts');

  useEffect(() => {
    let active = true;
    listOrders().then(
      (orders) => {
        if (active) setState({ kind: 'ready', orders });
      },
      (error: unknown) => {
        if (active) setState({ kind: 'error', message: errorMessage(error) });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function handleAction(order: Order, type: OrderActionType) {
    setActionError(null);
    try {
      const updated = await performOrderAction(order.id, toAction(type));
      invariant(updated.id === order.id, 'an action returns the order it was applied to');
      setState((current) =>
        current.kind === 'ready'
          ? {
              kind: 'ready',
              orders: current.orders.map((o) => (o.id === updated.id ? updated : o)),
            }
          : current,
      );
    } catch (error) {
      if (error instanceof InvariantError) setBug(error);
      else setActionError(errorMessage(error));
    }
  }

  if (state.kind === 'loading') return <p role="status">Loading orders…</p>;
  if (state.kind === 'error') return <p role="alert">Could not load orders: {state.message}</p>;

  return (
    <section aria-labelledby="orders-heading">
      <h2 id="orders-heading">Orders</h2>
      {actionError && <p role="alert">{actionError}</p>}
      <table>
        <thead>
          <tr>
            <th scope="col">Order</th>
            <th scope="col">Customer</th>
            <th scope="col">Items</th>
            <th scope="col">Total</th>
            <th scope="col">Status</th>
            <th scope="col">Actions</th>
            {showReceipts && <th scope="col">Receipt</th>}
          </tr>
        </thead>
        <tbody>
          {state.orders.map((order) => (
            <tr key={order.id} data-testid={`order-${order.id}`}>
              <th scope="row">{order.id}</th>
              <td>{order.customerId}</td>
              <td>{order.lines.length}</td>
              <td>{formatMoney(orderTotal(order))}</td>
              <td>
                <span className={`status status-${order.status}`}>{order.status}</span>
              </td>
              <td>
                {availableActions(order).map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-label={`${ACTION_LABELS[type]} order ${order.id}`}
                    onClick={() => void handleAction(order, type)}
                  >
                    {ACTION_LABELS[type]}
                  </button>
                ))}
              </td>
              {showReceipts && (
                <td>
                  <details>
                    <summary aria-label={`Receipt for order ${order.id}`}>Receipt</summary>
                    <pre>{formatReceipt(order)}</pre>
                  </details>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
