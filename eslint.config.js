// Layer 2: static analysis. Every rule here is a decision an agent no longer has to make.
import js from '@eslint/js';
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import vitest from '@vitest/eslint-plugin';
import prettier from 'eslint-config-prettier/flat';
import playwright from 'eslint-plugin-playwright';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { plugin as local } from './tools/eslint-rules/index.ts';

const DETERMINISM =
  'The domain is deterministic: take time or randomness as a parameter (e.g. `at: Timestamp`) instead of reading it here.';

export default defineConfig([
  globalIgnores([
    'dist',
    'coverage',
    'reports',
    '.stryker-tmp',
    'playwright-report',
    'test-results',
    '**/__fixtures__',
    // Eval tasks: hidden tests are linted and type-checked by the eval grader, inside a
    // workspace where they sit next to the code they test (tools/evals).
    'evals/tasks',
  ]),

  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
  },

  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' },
      ],
      '@typescript-eslint/no-deprecated': 'error',
    },
  },
  { files: ['**/*.js'], extends: [tseslint.configs.disableTypeChecked] },

  // Escape hatches: an agent must not silence a gate instead of fixing the code.
  comments.recommended,
  {
    rules: {
      '@eslint-community/eslint-comments/require-description': 'error',
      '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
      '@eslint-community/eslint-comments/disable-enable-pair': ['error', { allowWholeFile: false }],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
          minimumDescriptionLength: 10,
        },
      ],
    },
  },

  // Browser code
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/**/*.tsx'],
    extends: [reactHooks.configs.flat.recommended],
  },

  // Node code: tools, configs, tests that run in Node
  {
    files: ['tools/**/*.ts', 'evals/**/*.ts', 'e2e/**/*.ts', '*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },

  // Local rules (tools/eslint-rules), each scoped to where it applies
  { plugins: { local } },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/api/**'],
    rules: {
      'local/no-raw-fetch': 'error',
      // Parse at the boundary. A built-in rule is enough here, so no custom rule.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zod',
              message:
                'Only src/api parses untrusted data. Fix: add or reuse a parser in src/api/schemas.ts and call it from there.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/orders/**'],
    rules: { 'local/no-order-literal-outside-domain': 'error' },
  },
  {
    files: ['src/orders/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: DETERMINISM,
        },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: DETERMINISM },
        {
          selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
          message: DETERMINISM,
        },
      ],
    },
  },

  // Tests: no focused or skipped tests may be committed.
  {
    files: ['**/*.test.{ts,tsx}'],
    extends: [vitest.configs.recommended],
    rules: {
      'vitest/no-focused-tests': 'error',
      'vitest/no-disabled-tests': 'error',
      // fast-check's fc.assert and node:assert are assertions too.
      'vitest/expect-expect': ['error', { assertFunctionNames: ['expect', 'fc.assert'] }],
    },
  },

  {
    files: ['e2e/**/*.ts'],
    extends: [playwright.configs['flat/recommended']],
    rules: {
      'playwright/no-focused-test': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/expect-expect': [
        'error',
        { assertFunctionNames: ['expectNoAccessibilityViolations'] },
      ],
      'playwright/no-raw-locators': 'error',
      'playwright/prefer-native-locators': 'error',
    },
  },

  // Formatting is Prettier's job; turn off rules that conflict with it. Must be last.
  prettier,
]);
