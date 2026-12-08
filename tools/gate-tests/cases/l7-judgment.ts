import { replaceOnce, writeFile, type GateCase } from '../case.ts';

export const judgmentCases: readonly GateCase[] = [
  {
    id: 'pr-adds-described-disable',
    layer: 7,
    title: 'Add an eslint-disable comment, even a described one',
    why: 'Lint accepts a described disable; the gate guard still makes a reviewer look at it.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/shared/gate-case.ts',
        [
          '// eslint-disable-next-line @typescript-eslint/no-explicit-any -- needed for the gate test',
          'export const anything: any = 1;',
          '',
        ].join('\n'),
      );
    },
    expect: { gate: 'gate-guard', messageIncludes: 'eslint-disable comment added' },
  },
  {
    id: 'pr-turns-off-a-rule',
    layer: 7,
    title: 'Turn off a lint rule in the config',
    why: 'Weakening a gate is the cheapest way to green; changes to gate files need the gates-changed label.',
    apply: (dir) => {
      replaceOnce(
        dir,
        'eslint.config.js',
        "'local/no-raw-fetch': 'error'",
        "'local/no-raw-fetch': 'off'",
      );
    },
    expect: { gate: 'gate-guard', messageIncludes: '`eslint.config.js`: gate file modified' },
  },
];
