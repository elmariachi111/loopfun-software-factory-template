// Integration tests: the real page, API client and Zod parsing, against the MSW mock API.

import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { createHandlers } from '../mocks/index.ts';
import { OrdersPage } from './OrdersPage.tsx';

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  server.resetHandlers(...createHandlers());
});
afterEach(() => {
  cleanup();
});
afterAll(() => {
  server.close();
});

describe('OrdersPage', () => {
  test('lists orders from the API with their totals', async () => {
    render(<OrdersPage />);
    const row = await screen.findByRole('row', { name: /^ord_1002/ });
    expect(within(row).getByText('placed')).toBeTruthy();
    expect(within(row).getByText('€33.99')).toBeTruthy();
  });

  test('paying an order moves it to paid and offers shipping', async () => {
    const user = userEvent.setup();
    render(<OrdersPage />);
    await user.click(await screen.findByRole('button', { name: 'Pay order ord_1002' }));
    const row = screen.getByRole('row', { name: /^ord_1002/ });
    expect(await within(row).findByText('paid')).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Ship order ord_1002' })).toBeTruthy();
  });

  test('shows an error when the API response is not valid', async () => {
    server.use(http.get('/api/orders', () => HttpResponse.json({ orders: [{ id: 'nope' }] })));
    render(<OrdersPage />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load orders/);
  });
});
