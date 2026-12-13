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
