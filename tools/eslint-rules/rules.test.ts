import { join } from 'node:path';
import { RuleTester } from '@typescript-eslint/rule-tester';
import { afterAll, describe, expect, it, test } from 'vitest';
import { rules } from './index.ts';
import { noOrderLiteralOutsideDomain } from './no-order-literal-outside-domain.ts';
import { noRawFetch } from './no-raw-fetch.ts';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const FIXTURES = join(import.meta.dirname, '__fixtures__');

const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: { allowDefaultProject: ['*.ts'] },
      tsconfigRootDir: FIXTURES,
    },
  },
});

const filename = join(FIXTURES, 'src', 'ui', 'file.ts');

ruleTester.run('no-raw-fetch', noRawFetch, {
  valid: [
    { code: `import { listOrders } from '../api/index.ts'; void listOrders;`, filename },
    { code: `function fetch(x: string) { return x; } fetch('local');`, filename },
    { code: `const fetch = (x: string) => x; fetch('shadowed');`, filename },
    { code: `import { http } from 'msw'; void http;`, filename },
  ],
  invalid: [
    { code: `void fetch('/api/orders');`, filename, errors: [{ messageId: 'rawNetwork' }] },
    { code: `void window.fetch('/api/orders');`, filename, errors: [{ messageId: 'rawNetwork' }] },
    { code: `void globalThis.fetch('/x');`, filename, errors: [{ messageId: 'rawNetwork' }] },
    {
      code: `const xhr = new XMLHttpRequest(); void xhr;`,
      filename,
      errors: [{ messageId: 'rawNetwork' }],
    },
    {
      code: `const ws = new WebSocket('wss://x'); void ws;`,
      filename,
      errors: [{ messageId: 'rawNetwork' }],
    },
    {
      code: `import axios from 'axios'; void axios;`,
      filename,
      errors: [{ messageId: 'rawNetwork' }],
    },
  ],
});

ruleTester.run('no-order-literal-outside-domain', noOrderLiteralOutsideDomain, {
  valid: [
    {
      code: `const x: { id: string; status: string } = { id: 'ord_1', status: 'paid' }; void x;`,
      filename,
    },
    {
      // Same name, but not the domain type.
      code: `import type { PaidOrder } from './local-order.ts'; const o: PaidOrder = { id: 'ord_1' }; void o;`,
      filename,
    },
    {
      code: `import type { Order } from '../orders/order.ts'; declare const o: Order; const copy = o; void copy;`,
      filename,
    },
  ],
  invalid: [
    {
      code: `import type { PaidOrder } from '../orders/order.ts'; const o: PaidOrder = { id: 'ord_1', status: 'paid', amountPaid: 1 }; void o;`,
      filename,
      errors: [{ messageId: 'orderLiteral', data: { type: 'PaidOrder' } }],
    },
    {
      code: `import type { Order } from '../orders/order.ts'; const orders: Order[] = [{ id: 'ord_1', status: 'draft' }]; void orders;`,
      filename,
      errors: [{ messageId: 'orderLiteral' }],
    },
    {
      code: `import type { DraftOrder, Order } from '../orders/order.ts'; declare const d: DraftOrder; const o = { ...d, status: 'paid', amountPaid: 5 } as Order; void o;`,
      filename,
      errors: [{ messageId: 'orderLiteral' }],
    },
    {
      code: `import type { Order } from '../orders/order.ts'; function make(): Order { return { id: 'ord_1', status: 'draft' }; } void make;`,
      filename,
      errors: [{ messageId: 'orderLiteral' }],
    },
  ],
});

// Agents read error messages; each one must say how to fix the problem and where to read more.
test.each(Object.entries(rules))('%s messages say how to fix the problem', (name, rule) => {
  for (const message of Object.values(rule.meta.messages)) {
    expect(message).toContain('Fix:');
    expect(message).toContain(`tools/eslint-rules/README.md#${name}`);
  }
});
