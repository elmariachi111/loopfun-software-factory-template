import { ESLintUtils } from '@typescript-eslint/utils';

interface LocalRuleDocs {
  readonly description: string;
  readonly requiresTypeChecking?: boolean;
}

/** Every local rule links to its section in tools/eslint-rules/README.md. */
export const createRule = ESLintUtils.RuleCreator<LocalRuleDocs>(
  (name) => `tools/eslint-rules/README.md#${name}`,
);
