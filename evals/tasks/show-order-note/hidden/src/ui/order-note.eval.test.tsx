import { cleanup, render, screen, within } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { createHandlers } from '../mocks/index.ts';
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

test('shows the customer note from the API in a Note column', async () => {
  server.use(...createHandlers());
  render(<OrdersPage />);
  const row = await screen.findByRole('row', { name: /^ord_1002/ });
  expect(within(row).getByText('Please gift wrap')).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'Note' })).toBeTruthy();
});

test('accepts a note of exactly 200 characters', async () => {
  server.use(...createHandlers(undefined, { ord_1002: 'y'.repeat(200) }));
  render(<OrdersPage />);
  const row = await screen.findByRole('row', { name: /^ord_1002/ });
  expect(within(row).getByText('y'.repeat(200))).toBeTruthy();
});

test('rejects a response with a note longer than 200 characters', async () => {
  server.use(...createHandlers(undefined, { ord_1002: 'x'.repeat(201) }));
  render(<OrdersPage />);
  expect((await screen.findByRole('alert')).textContent).toMatch(/Could not load orders/);
});
