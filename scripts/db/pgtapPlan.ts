/**
 * What CI's pg_prove checks and the staging runner (pgtap-linked.ts) did not:
 * a file must run as many assertions as its plan(n) says. Null when they agree
 * or the file has no fixed plan.
 */
export function planProblem(sql: string, ran: number): string | null {
  const m = /SELECT\s+plan\(\s*(\d+)\s*\)/i.exec(sql);
  if (!m) return null;
  const planned = Number(m[1]);
  return planned === ran ? null : `planned ${planned} tests but ran ${ran}`;
}

const ASSERTION = /^SELECT\s+(ok|is|isnt|throws_ok|lives_ok|results_eq|set_eq|bag_eq|matches|cmp_ok|has_table|has_column|has_function|col_not_null|policies_are|is_empty|isnt_empty|row_eq|pass|fail)\s*\(/i;

/**
 * The other thing pg_prove checks: the results come out numbered 1, 2, 3... A file that holds its results in
 * test_output and prints them at the end must send every assertion there, or the ones printed straight away
 * come out first. Null when in order.
 */
export function orderProblem(sql: string): string | null {
  if (!/CREATE\s+TEMP\s+TABLE\s+test_output/i.test(sql)) return null;
  const lines = sql.split(/\r?\n/);
  const i = lines.findIndex((l) => ASSERTION.test(l.trim()));
  return i < 0 ? null : `line ${i + 1} prints its result straight away while the others go through test_output: pg_prove will find them out of sequence`;
}
