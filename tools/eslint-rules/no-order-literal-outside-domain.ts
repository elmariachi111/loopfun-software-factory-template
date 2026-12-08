import { ESLintUtils } from '@typescript-eslint/utils';
import type ts from 'typescript';
import { createRule } from './create-rule.ts';

// Enabled for src/** except src/orders/** (see eslint.config.js).
// A type-aware rule: it asks the type checker what type an object literal is being
// used as. No pattern-based linter can express this, which is why the template uses ESLint.

const ORDER_TYPES = new Set([
  'Order',
  'DraftOrder',
  'PlacedOrder',
  'PaidOrder',
  'ShippedOrder',
  'CancelledOrder',
]);
const DOMAIN_FILE = /[\\/]src[\\/]orders[\\/]/;

function declaredInDomain(symbol: ts.Symbol): boolean {
  return (symbol.declarations ?? []).some((d) => DOMAIN_FILE.test(d.getSourceFile().fileName));
}

function orderTypeName(type: ts.Type): string | undefined {
  const own = type.aliasSymbol ?? type.getSymbol();
  if (own && ORDER_TYPES.has(own.getName()) && declaredInDomain(own)) return own.getName();
  if (type.isUnion()) {
    for (const member of type.types) {
      const name = orderTypeName(member);
      if (name) return name;
    }
  }
  return undefined;
}

export const noOrderLiteralOutsideDomain = createRule({
  name: 'no-order-literal-outside-domain',
  meta: {
    type: 'problem',
    docs: {
      description: 'Orders are created only by the domain, so their invariants hold.',
      requiresTypeChecking: true,
    },
    schema: [],
    defaultOptions: [],
    messages: {
      orderLiteral:
        'Object literal used as `{{type}}` outside src/orders. ' +
        'Fix: build orders with the domain functions (createDraft, addLine, place, pay, ship, cancel, applyAction) from src/orders/index.ts, ' +
        'or parse untrusted data with src/api. See tools/eslint-rules/README.md#no-order-literal-outside-domain',
    },
  },
  create(context) {
    const services = ESLintUtils.getParserServices(context);
    const checker = services.program.getTypeChecker();
    return {
      ObjectExpression(node) {
        const tsNode = services.esTreeNodeToTSNodeMap.get(node);
        const contextual = checker.getContextualType(tsNode);
        const type = contextual && orderTypeName(contextual);
        if (type) context.report({ node, messageId: 'orderLiteral', data: { type } });
      },
    };
  },
});
