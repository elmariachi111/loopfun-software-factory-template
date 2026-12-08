import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'vitest';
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

test('refunding a shipped order through the API marks it refunded', async () => {
  const user = userEvent.setup();
  render(<OrdersPage />);
  await user.click(await screen.findByRole('button', { name: 'Refund order ord_1004' }));
  const row = screen.getByRole('row', { name: /^ord_1004/ });
  expect(await within(row).findByText('refunded')).toBeTruthy();
  expect(within(row).queryAllByRole('button')).toHaveLength(0);
});
