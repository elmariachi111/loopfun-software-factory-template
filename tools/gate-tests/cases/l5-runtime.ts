import { writeFile, type GateCase } from '../case.ts';

export const runtimeCases: readonly GateCase[] = [
  {
    id: 'openfeature-outside-flags',
    layer: 5,
    title: 'Read a feature flag from OpenFeature directly',
    why: 'Flags are read through src/flags, so every flag is typed and declared once, and swapping the vendor touches one module.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/ui/gate-case.ts',
        "import { OpenFeature } from '@openfeature/web-sdk';\n\nexport const beta = OpenFeature.getClient().getBooleanValue('beta', false);\n",
      );
    },
    expect: { gate: 'boundaries', messageIncludes: 'flags-only-through-src-flags' },
  },
  {
    id: 'unknown-flag',
    layer: 5,
    title: "Read a flag that isn't declared",
    why: 'A typo in a flag name would silently return the default; declared flag keys make it a type error.',
    apply: (dir) => {
      writeFile(
        dir,
        'src/ui/gate-case.ts',
        "import { isEnabled } from '../flags/index.ts';\n\nexport const beta = isEnabled('order-reciepts');\n",
      );
    },
    expect: { gate: 'typecheck', messageIncludes: 'order-reciepts' },
  },
];
