import { describe, expect, it } from 'vitest';
import { planProblem } from './pgtapPlan';

// CI's pg_prove fails a file whose assertions differ from its plan(n); the staging runner
// (pgtap-linked.ts) only counted failures, so invoice_number_start_test.sql passed there with
// plan(17) and 18 assertions and went red in CI (seen-quickstart-settings-invoice-numbers-task.md).
describe('planProblem', () => {
  it('the plan and the assertions agree', () => {
    expect(planProblem('BEGIN;\nSELECT plan(18);\n', 18)).toBeNull();
  });
  it('more assertions than planned', () => {
    expect(planProblem('SELECT plan(17);', 18)).toBe('planned 17 tests but ran 18');
  });
  it('fewer', () => {
    expect(planProblem('SELECT  plan( 5 );', 3)).toBe('planned 5 tests but ran 3');
  });
  it('no_plan() has nothing to compare', () => {
    expect(planProblem('SELECT no_plan();', 4)).toBeNull();
  });
});
