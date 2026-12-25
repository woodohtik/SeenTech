import type express from 'express';
import { authenticate } from '../middleware/authMiddleware.ts';
import { logToolCall, type AssistantToolContext } from '../assistantToolGuard';

// seen-salem-actions-inventory-task.md, founder question 12: Salem's draft cards save in the browser
// with the employee's own session; what happened (saved or cancelled) is reported here and logged with
// logToolCall, like the draft itself. This route writes the log row only.
const NAMES: Record<string, string> = { draftInventoryItem: 'saveInventoryItem', draftInventoryImport: 'saveInventoryImport' };
const count = (n: unknown) => n === undefined || (Number.isInteger(n) && (n as number) >= 0 && (n as number) < 100000);

export function cardOutcomeLog(body: any, user: any): { ctx: AssistantToolContext; name: string; params: Record<string, unknown> } | null {
  const name = NAMES[body?.tool];
  if (!name || !user?.tenantId || !user?.uid) return null;
  if (body.status !== 'saved' && body.status !== 'cancelled') return null;
  if (!count(body.count) || !count(body.failed)) return null;
  if (body.itemId !== undefined && (typeof body.itemId !== 'string' || body.itemId.length > 64)) return null;
  const params: Record<string, unknown> = { status: body.status };
  for (const k of ['itemId', 'count', 'failed']) if (body[k] !== undefined) params[k] = body[k];
  return { ctx: { tenantId: user.tenantId, userId: user.uid, userRole: user.role, staffId: user.staffId }, name, params };
}

export function registerAssistantCardOutcomeRoute(app: express.Express) {
  app.post('/api/assistant/card-outcome', authenticate, async (req: any, res) => {
    const row = cardOutcomeLog(req.body, req.user);
    if (!row) return res.status(400).json({ error: 'bad_outcome' });
    await logToolCall(row.ctx, row.name, row.params, false);
    return res.status(204).end();
  });
}
