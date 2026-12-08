import { http, HttpResponse } from 'msw';
import { parseOrderAction } from '../api/index.ts';
import { isOrderId, TransitionError, timestampFromDate } from '../orders/index.ts';
import { createOrderStore, type OrderStore } from './store.ts';

export function createHandlers(store: OrderStore = createOrderStore()) {
  return [
    http.get('/api/orders', () => HttpResponse.json({ orders: store.list() })),

    http.post<{ id: string }>('/api/orders/:id/actions', async ({ params, request }) => {
      if (!isOrderId(params.id)) {
        return HttpResponse.json({ error: `invalid order id ${params.id}` }, { status: 400 });
      }
      let action;
      try {
        action = parseOrderAction(await request.json());
      } catch {
        return HttpResponse.json({ error: 'invalid action' }, { status: 400 });
      }
      try {
        const order = store.apply(params.id, action, timestampFromDate(new Date()));
        if (!order) return HttpResponse.json({ error: 'not found' }, { status: 404 });
        return HttpResponse.json(order);
      } catch (error) {
        if (error instanceof TransitionError) {
          return HttpResponse.json({ error: error.message }, { status: 409 });
        }
        throw error;
      }
    }),
  ];
}
