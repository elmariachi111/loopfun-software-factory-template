import { AST_NODE_TYPES, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import { createRule } from './create-rule.ts';

// Enabled for src/** except src/api/** (see eslint.config.js).
// `no-restricted-globals` would catch a bare `fetch(...)`, but not `window.fetch`,
// `globalThis.fetch`, `new XMLHttpRequest()` or HTTP client imports, hence a custom rule.

const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
const NETWORK_FUNCTIONS = new Set(['fetch']);
const NETWORK_CONSTRUCTORS = new Set(['XMLHttpRequest', 'WebSocket', 'EventSource']);
const HTTP_CLIENT_PACKAGES = new Set([
  'axios',
  'ky',
  'ofetch',
  'node-fetch',
  'undici',
  'superagent',
]);

function isGlobal(
  context: Readonly<TSESLint.RuleContext<string, unknown[]>>,
  node: TSESTree.Identifier,
): boolean {
  for (
    let scope: TSESLint.Scope.Scope | null = context.sourceCode.getScope(node);
    scope;
    scope = scope.upper
  ) {
    const variable = scope.set.get(node.name);
    if (variable) return variable.defs.length === 0;
  }
  return true;
}

export const noRawFetch = createRule({
  name: 'no-raw-fetch',
  meta: {
    type: 'problem',
    docs: { description: 'Network access only through src/api, so every response is parsed.' },
    schema: [],
    defaultOptions: [],
    messages: {
      rawNetwork:
        '{{what}} outside src/api. ' +
        'Fix: add a function to src/api/client.ts that calls the endpoint and parses the response into domain types, then call that function. ' +
        'See tools/eslint-rules/README.md#no-raw-fetch',
    },
  },
  create(context) {
    const report = (node: TSESTree.Node, what: string) => {
      context.report({ node, messageId: 'rawNetwork', data: { what } });
    };
    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type === AST_NODE_TYPES.Identifier &&
          NETWORK_FUNCTIONS.has(callee.name) &&
          isGlobal(context, callee)
        ) {
          report(node, `\`${callee.name}()\` called`);
        }
        if (
          callee.type === AST_NODE_TYPES.MemberExpression &&
          callee.object.type === AST_NODE_TYPES.Identifier &&
          GLOBAL_OBJECTS.has(callee.object.name) &&
          callee.property.type === AST_NODE_TYPES.Identifier &&
          NETWORK_FUNCTIONS.has(callee.property.name)
        ) {
          report(node, `\`${callee.object.name}.${callee.property.name}()\` called`);
        }
      },
      NewExpression(node) {
        if (
          node.callee.type === AST_NODE_TYPES.Identifier &&
          NETWORK_CONSTRUCTORS.has(node.callee.name) &&
          isGlobal(context, node.callee)
        ) {
          report(node, `\`new ${node.callee.name}()\``);
        }
      },
      ImportDeclaration(node) {
        if (HTTP_CLIENT_PACKAGES.has(node.source.value)) {
          report(node, `HTTP client \`${node.source.value}\` imported`);
        }
      },
    };
  },
});
