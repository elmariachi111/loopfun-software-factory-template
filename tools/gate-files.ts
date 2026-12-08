// Files that define the quality gates. Changing them changes what "green" means, so
// they get extra scrutiny: the agent hook asks a human before editing them, and the
// gate guard in CI flags pull requests that touch them (label `gates-changed`).

export const GATE_FILE_PATTERNS: readonly RegExp[] = [
  /^tsconfig(\.[a-z]+)?\.json$/,
  /^eslint\.config\.[cm]?[jt]s$/,
  /^tools\/eslint-rules\//,
  /^\.dependency-cruiser\.[cm]?js$/,
  /^knip\.jsonc?$/,
  /^\.prettierrc(\.json)?$/,
  /^\.prettierignore$/,
  /^stryker\.config\.json$/,
  /^vitest\.config\.ts$/,
  /^playwright\.config\.ts$/,
  /^tools\/verify(\.steps)?\.ts$/,
  /^tools\/gate-files\.ts$/,
  /^tools\/gate-guard\.ts$/,
  /^tools\/gate-tests\//,
  /^tools\/agent-hooks\//,
  /^\.claude\/settings\.json$/,
  /^\.github\/workflows\//,
  /^\.github\/CODEOWNERS$/,
  /(^|\/)__golden__\//,
];

/** `path` is relative to the repository root, with forward slashes. */
export function isGateFile(path: string): boolean {
  return GATE_FILE_PATTERNS.some((pattern) => pattern.test(path));
}
