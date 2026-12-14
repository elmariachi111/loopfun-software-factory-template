// Layer 2: architecture and import boundaries. Each rule's `comment` is printed on
// failure and tells the reader how to fix the violation.
// Generic rules cover every module, so a new module (npm run new:module) needs no config.

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-deep-imports',
      severity: 'error',
      comment:
        "Another module is imported through a private file. Fix: import from that module's src/<module>/index.ts, and export what you need from there if it is missing.",
      from: { path: '^src/([^/]+)/' },
      to: { path: '^src/([^/]+)/', pathNot: ['^src/$1/', '^src/[^/]+/index\\.tsx?$'] },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment:
        'src/orders is the domain: plain TypeScript with no UI, network or mock dependencies. Fix: move the code that needs them into src/ui or src/api and pass plain data into the domain.',
      from: { path: '^src/orders/' },
      to: { path: '^src/(ui|api|mocks)/' },
    },
    {
      name: 'domain-has-no-packages',
      severity: 'error',
      comment:
        'src/orders must not depend on npm packages, so it stays portable and fast to test. Fix: keep framework and library code in src/ui or src/api.',
      from: { path: '^src/orders/', pathNot: '\\.test\\.ts$' },
      to: {
        dependencyTypes: [
          'npm',
          'npm-dev',
          'npm-peer',
          'npm-optional',
          'npm-no-pkg',
          'npm-unknown',
        ],
      },
    },
    {
      name: 'shared-knows-no-modules',
      severity: 'error',
      comment:
        'src/shared holds tiny helpers with no domain knowledge. Fix: move code that needs a module into that module.',
      from: { path: '^src/shared/' },
      to: { path: '^src/(?!shared/)' },
    },
    {
      name: 'nothing-depends-on-ui',
      severity: 'error',
      comment:
        'Modules must not depend on src/ui; dependencies point from the UI inwards. Fix: move the shared logic out of src/ui into the module that owns it.',
      from: { path: '^src/', pathNot: ['^src/ui/', '^src/main\\.tsx$'] },
      to: { path: '^src/ui/' },
    },
    {
      name: 'mocks-only-in-entry-and-tests',
      severity: 'error',
      comment:
        'src/mocks is a stand-in backend wired up in src/main.tsx. Fix: call the API through src/api; only the entry point and tests may use the mocks.',
      from: { path: '^src/', pathNot: ['^src/mocks/', '^src/main\\.tsx$', '\\.test\\.tsx?$'] },
      to: { path: '^src/mocks/' },
    },
    {
      name: 'testing-only-in-tests',
      severity: 'error',
      comment:
        'src/testing holds test support (fast-check arbitraries). Fix: import it only from *.test.ts(x) files.',
      from: { path: '^src/', pathNot: ['^src/testing/', '\\.test\\.tsx?$'] },
      to: { path: '^src/testing/' },
    },
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        'Circular dependency. Fix: move the shared part into a module both can import, or invert one dependency.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-dev-deps-in-app',
      severity: 'error',
      comment:
        'App code imports a devDependency, which will be missing in production. Fix: move the package to "dependencies", or keep the import in tests or tools.',
      from: { path: '^src/', pathNot: ['\\.test\\.tsx?$', '^src/testing/'] },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'flags-only-through-src-flags',
      severity: 'error',
      comment:
        'OpenFeature is imported outside src/flags. Fix: read flags with isEnabled() from src/flags/index.ts, and add new flags to its DEFAULTS, so every flag is typed and a vendor swap touches one module.',
      from: { path: '^src/', pathNot: '^src/flags/' },
      to: { path: '@openfeature/' },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment:
        'Import cannot be resolved. Fix: check the path and file extension (imports use explicit .ts/.tsx).',
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.app.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'browser', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js'],
    },
  },
};
