// Local ESLint plugin: rules specific to this codebase. Registered as `local/*` in eslint.config.js.
import { noOrderLiteralOutsideDomain } from './no-order-literal-outside-domain.ts';
import { noRawFetch } from './no-raw-fetch.ts';

export const rules = {
  'no-raw-fetch': noRawFetch,
  'no-order-literal-outside-domain': noOrderLiteralOutsideDomain,
};

export const plugin = {
  meta: { name: 'local' },
  rules,
};
