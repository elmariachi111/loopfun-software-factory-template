import { describe, expect, test } from 'vitest';
import { analyze, decide, parseAddedLines, parseNameStatus } from './gate-guard.ts';

const DIFF = `diff --git a/src/ui/App.tsx b/src/ui/App.tsx
index 1111111..2222222 100644
--- a/src/ui/App.tsx
+++ b/src/ui/App.tsx
@@ -3,0 +4,2 @@ import { OrdersPage } from './OrdersPage.tsx';
+// eslint-disable-next-line @typescript-eslint/no-explicit-any -- quick fix
+const x: any = 1;
@@ -10 +12 @@ export function App() {
-  return null;
+  return x; // @ts-expect-error later
diff --git a/README.md b/README.md
--- a/README.md
+++ b/README.md
@@ -1,0 +2 @@
+Never add eslint-disable comments.
diff --git a/src/orders/order.test.ts b/src/orders/order.test.ts
new file mode 100644
--- /dev/null
+++ b/src/orders/order.test.ts
@@ -0,0 +1,2 @@
+test.only('focus', () => {});
+test.skip('later', () => {});
diff --git a/tools/verify.steps.ts b/tools/verify.steps.ts
--- a/tools/verify.steps.ts
+++ b/tools/verify.steps.ts
@@ -1,0 +2,2 @@
+  fix: 'Never add eslint-disable or @ts-expect-error to get green.',
+RuleTester.itOnly = it.only;
`;

describe('parseAddedLines', () => {
  test('tracks file paths and new line numbers across hunks', () => {
    expect(parseAddedLines(DIFF).map((l) => `${l.path}:${l.line}`)).toEqual([
      'src/ui/App.tsx:4',
      'src/ui/App.tsx:5',
      'src/ui/App.tsx:12',
      'README.md:2',
      'src/orders/order.test.ts:1',
      'src/orders/order.test.ts:2',
      'tools/verify.steps.ts:2',
      'tools/verify.steps.ts:3',
    ]);
  });
});

describe('parseNameStatus', () => {
  test('reads modified, added and renamed files', () => {
    expect(parseNameStatus('M\teslint.config.js\nA\tsrc/x.ts\nR087\told.ts\tnew.ts\n')).toEqual([
      { status: 'M', path: 'eslint.config.js' },
      { status: 'A', path: 'src/x.ts' },
      { status: 'R087', path: 'new.ts', oldPath: 'old.ts' },
    ]);
  });
});

describe('analyze', () => {
  test('flags escape-hatch comments and calls, not prose or references that mention them', () => {
    const findings = analyze([], parseAddedLines(DIFF));
    expect(findings.map((f) => f.path)).toEqual([
      'src/ui/App.tsx:4',
      'src/ui/App.tsx:12',
      'src/orders/order.test.ts:1',
      'src/orders/order.test.ts:2',
    ]);
    expect(findings.every((f) => f.kind === 'escape-hatch')).toBe(true);
  });

  test.each([
    ['M\teslint.config.js', 'eslint.config.js', 'modified'],
    ['M\ttsconfig.base.json', 'tsconfig.base.json', 'modified'],
    ['A\ttools/eslint-rules/new-rule.ts', 'tools/eslint-rules/new-rule.ts', 'added'],
    ['D\tknip.json', 'knip.json', 'deleted'],
    ['M\tsrc/orders/__golden__/receipt-paid.txt', 'src/orders/__golden__/receipt-paid.txt', ''],
    ['D\tsrc/orders/__golden__/receipt-paid.txt', 'src/orders/__golden__/receipt-paid.txt', ''],
    [
      'R100\tsrc/orders/__golden__/receipt-paid.txt\tsrc/orders/__golden__/receipt-x.txt',
      'src/orders/__golden__/receipt-x.txt',
      'renamed',
    ],
    ['M\t.github/workflows/ci.yml', '.github/workflows/ci.yml', ''],
    ['R100\t.dependency-cruiser.js\tconfig/old-cruiser.js', '.dependency-cruiser.js', 'renamed'],
  ])('flags the gate file in "%s"', (nameStatus, path, verb) => {
    const [finding] = analyze(parseNameStatus(nameStatus), []);
    expect(finding?.kind).toBe('gate-file');
    expect(finding?.path).toBe(path);
    expect(finding?.detail).toContain(verb);
  });

  test('gate test cases may contain escape hatches, but are still gate files', () => {
    const path = 'tools/gate-tests/cases/l2-static.ts';
    const findings = analyze(parseNameStatus(`M\t${path}`), [
      { path, line: 3, text: "  '// eslint-disable-next-line no-console'," },
    ]);
    expect(findings).toEqual([{ kind: 'gate-file', path, detail: 'gate file modified' }]);
  });

  test('a new golden file adds a check, so it is not flagged', () => {
    expect(analyze(parseNameStatus('A\tsrc/orders/__golden__/receipt-refunded.txt'), [])).toEqual(
      [],
    );
  });

  test('ignores ordinary source changes', () => {
    expect(analyze(parseNameStatus('M\tsrc/ui/App.tsx\nA\tdocs/new.md'), [])).toEqual([]);
  });
});

describe('decide', () => {
  const finding = { kind: 'gate-file', path: 'eslint.config.js', detail: 'modified' } as const;

  test('passes when nothing is flagged', () => {
    expect(decide([], [])).toBe(true);
  });

  test('fails when something is flagged and the PR has no override label', () => {
    expect(decide([finding], ['enhancement'])).toBe(false);
  });

  test('passes with the gates-changed label', () => {
    expect(decide([finding], ['gates-changed'])).toBe(true);
  });
});
