import { captureServerException, logger } from '../logger.ts';

/**
 * seen-leads-sheet-crm-task.md, phase 2 item 4: a failed send goes to the log
 * and to Sentry -- the reason only (sinkError: no name, no phone; Sentry's
 * beforeSend scrubs again). Once per reason in one request or run.
 */
export function syncReporter(): (error: string) => void {
  const seen = new Set<string>();
  return (error: string) => {
    if (seen.has(error)) return;
    seen.add(error);
    logger.warn({ reason: error }, '[leads-sync] a send to the team\'s sheet failed -- kept, sent again later');
    void captureServerException(new Error(`[leads-sync] ${error}`), { kind: 'leads_sync' });
  };
}
