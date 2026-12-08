import type { Order, OrderAction, OrderId } from '../orders/index.ts';
import { parseOrder, parseOrders } from './schemas.ts';

// The only module that talks to the network. Every response is parsed into domain
// types before it leaves this file.

const BASE_URL = '/api';

class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const headers = new Headers(init?.headers);
  headers.set('content-type', 'application/json');
  const response = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    const body = await response.text();
    throw new ApiError(response.status, `${init?.method ?? 'GET'} ${path} failed: ${body}`);
  }
  return response.json();
}

export async function listOrders(): Promise<readonly Order[]> {
  return parseOrders(await request('/orders'));
}

export async function performOrderAction(id: OrderId, action: OrderAction): Promise<Order> {
  return parseOrder(
    await request(`/orders/${id}/actions`, { method: 'POST', body: JSON.stringify(action) }),
  );
}
