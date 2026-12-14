import type { GateCase } from '../case.ts';
import { typeCases } from './l1-types.ts';
import { staticCases } from './l2-static.ts';
import { testCases } from './l3-tests.ts';
import { runtimeCases } from './l5-runtime.ts';
import { feedbackCases } from './l6-feedback.ts';
import { judgmentCases } from './l7-judgment.ts';

export const cases: readonly GateCase[] = [
  ...typeCases,
  ...staticCases,
  ...testCases,
  ...runtimeCases,
  ...feedbackCases,
  ...judgmentCases,
];
