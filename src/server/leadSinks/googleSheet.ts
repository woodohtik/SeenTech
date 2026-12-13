import type { LeadSink, SheetLead } from './index';

/**
 * seen-leads-sheet-crm-task.md, phase 2: the Google Sheet, through the Apps
 * Script web app in scripts/integrations/leads-sheet.gs. The secret goes in
 * the body: a web app cannot read request headers. The script answers
 * { ok: true } or { ok: false, error } (after Google's redirect, which fetch
 * follows).
 */
export function googleSheetSink(url: string, secret: string, fetchImpl: typeof fetch = fetch): LeadSink {
  async function call(action: 'upsert' | 'delete', lead: SheetLead | { lead_id: string }, signal: AbortSignal): Promise<void> {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, action, lead }),
      redirect: 'follow',
      signal,
    });
    if (!res.ok) throw new Error(`http ${res.status}`);
    let answer: { ok?: unknown; error?: unknown };
    try {
      answer = await res.json();
    } catch {
      throw new Error('not json');
    }
    if (answer?.ok !== true) throw new Error(typeof answer?.error === 'string' ? answer.error : 'refused');
  }
  return {
    name: 'sheet',
    upsert: (lead, signal) => call('upsert', lead, signal),
    remove: (leadId, signal) => call('delete', { lead_id: leadId }, signal),
  };
}
