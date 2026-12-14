// Runtime layer: feature flags and invariants, through the real page and the MSW mock API.

import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { setFlags } from '../flags/index.ts';
import { createHandlers } from '../mocks/index.ts';
import { createDraft, customerId, orderId, timestamp } from '../orders/index.ts';
import { InvariantError } from '../shared/index.ts';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { OrdersPage } from './OrdersPage.tsx';

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
beforeEach(() => {
  server.resetHandlers(...createHandlers());
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await setFlags({});
});
afterAll(() => {
  server.close();
});

test('the order-receipts flag shows and hides the receipt column', async () => {
  render(<OrdersPage />);
  expect(await screen.findByRole('columnheader', { name: 'Receipt' })).toBeTruthy();
  cleanup();

  await setFlags({ 'order-receipts': false });
  render(<OrdersPage />);
  await screen.findByRole('row', { name: /^ord_1002/ });
  expect(screen.queryByRole('columnheader', { name: 'Receipt' })).toBeNull();
});

test('in production, a violated invariant is reported and users see a generic error', async () => {
  // The API answers "pay ord_1002" with a different order: a bug, not a user error.
  const other = createDraft(
    orderId('ord_9999'),
    customerId('cus_1'),
    timestamp('2026-01-05T09:00:00.000Z'),
  );
  server.use(http.post('/api/orders/:id/actions', () => HttpResponse.json(other)));
  const onError = vi.fn<(error: unknown) => void>();
  vi.spyOn(console, 'error').mockImplementation(() => undefined); // React logs caught errors

  const user = userEvent.setup();
  render(
    <ErrorBoundary onError={onError} showDetails={false}>
      <OrdersPage />
    </ErrorBoundary>,
  );
  await user.click(await screen.findByRole('button', { name: 'Pay order ord_1002' }));

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe('Something went wrong. Reload the page to try again.');
  expect(onError).toHaveBeenCalledWith(
    new InvariantError('Invariant violated: an action returns the order it was applied to'),
  );
  expect(screen.queryByRole('table')).toBeNull();
});

test('in development, the error boundary shows the invariant that broke', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  function Broken(): never {
    throw new InvariantError('Invariant violated: example');
  }
  render(
    <ErrorBoundary onError={() => undefined} showDetails>
      <Broken />
    </ErrorBoundary>,
  );
  expect(screen.getByRole('alert').textContent).toContain('Invariant violated: example');
});
