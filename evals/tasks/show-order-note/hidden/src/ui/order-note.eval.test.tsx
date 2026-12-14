import { cleanup, render, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { createHandlers } from '../mocks/index.ts';
import {
  addLine,
  createDraft,
  customerId,
  isPlaceable,
  money,
  orderId,
  place,
  quantity,
  sku,
  timestamp,
} from '../orders/index.ts';
import { OrdersPage } from './OrdersPage.tsx';

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

// Serves one placed order, ord_1002, with the given note, as the backend would send it.
// It goes through the wire format instead of `createHandlers`' parameters, so the test
// doesn't depend on how the solution types notes in the mock (a branded type is fine).
function useNote(note: string): void {
  const T = timestamp('2026-01-05T09:00:00.000Z');
  const draft = addLine(createDraft(orderId('ord_1002'), customerId('cus_7'), T), {
    sku: sku('MUG-BLUE'),
    name: 'Blue mug',
    quantity: quantity(1),
    unitPrice: money(1250),
  });
  if (!isPlaceable(draft)) throw new Error('fixture order has no lines');
  const order = place(draft, T);
  server.use(http.get('/api/orders', () => HttpResponse.json({ orders: [{ ...order, note }] })));
}

test('shows the customer note from the API in a Note column', async () => {
  server.use(...createHandlers());
  render(<OrdersPage />);
  const row = await screen.findByRole('row', { name: /^ord_1002/ });
  expect(within(row).getByText('Please gift wrap')).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'Note' })).toBeTruthy();
});

test('accepts a note of exactly 200 characters', async () => {
  useNote('y'.repeat(200));
  render(<OrdersPage />);
  const row = await screen.findByRole('row', { name: /^ord_1002/ });
  expect(within(row).getByText('y'.repeat(200))).toBeTruthy();
});

test('rejects a response with a note longer than 200 characters', async () => {
  useNote('x'.repeat(201));
  render(<OrdersPage />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load orders/);
});
