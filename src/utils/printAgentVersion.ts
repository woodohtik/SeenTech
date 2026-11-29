/**
 * A print agent before 3.0.0 still holds the server's long poll open
 * (seen-vercel-usage-print-agent-task.md, phase 2): the cashier is asked to
 * update it. An unknown version shows nothing.
 */
export function agentNeedsUpdate(version: string | null | undefined): boolean {
  const major = Number(String(version || '').split('.')[0]);
  return Number.isFinite(major) && major > 0 && major < 3;
}
