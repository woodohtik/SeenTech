import { describe, expect, it } from 'vitest';
import { orderProblem, planProblem } from './pgtapPlan';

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

// A file that holds its results in test_output and prints them at the end (to read them across SET ROLE) must
// send every assertion there: one printed straight away comes out before the held ones, and pg_prove fails
// the file «Tests out of sequence» though all pass -- assistant_analytics_test.sql, golden 52519477761.
describe('orderProblem', () => {
  const held = 'CREATE TEMP TABLE test_output (seq INT GENERATED ALWAYS AS IDENTITY, line TEXT);\n';
  it('every assertion held, or a file that holds none: in order', () => {
    expect(orderProblem(`${held}INSERT INTO test_output (line) SELECT ok(true, 'a');\nSELECT line FROM test_output ORDER BY seq;`)).toBeNull();
    expect(orderProblem("SELECT ok(true, 'a');\nSELECT is(1, 1, 'b');")).toBeNull();
  });
  it('one printed straight away in a file that holds the rest', () => {
    expect(orderProblem(`${held}INSERT INTO test_output (line) SELECT ok(true, 'a');\nSELECT throws_ok($$x$$, '22023', NULL, 'b');\nSELECT line FROM test_output ORDER BY seq;`))
      .toBe('line 3 prints its result straight away while the others go through test_output: pg_prove will find them out of sequence');
  });
});
