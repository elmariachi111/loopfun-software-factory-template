import { replaceOnce, type GateCase } from '../case.ts';

export const feedbackCases: readonly GateCase[] = [
  {
    id: 'unresolvable-import',
    layer: 6,
    title: 'Import a file that does not exist',
    why: 'verify runs the production build too, so "it typechecks" is never mistaken for "it ships".',
    apply: (dir) => {
      replaceOnce(
        dir,
        'src/main.tsx',
        "import { App } from './ui/index.ts';",
        "import { App } from './ui/index.ts';\nimport './missing-gate-case.ts';",
      );
    },
    expect: { gate: 'build', messageIncludes: 'missing-gate-case' },
  },
];
