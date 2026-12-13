// The assistant tools' permission check and their audit row
// (assistant_tool_calls), moved out of assistantTools.ts unchanged
// (seen-assistant-speed-task.md, phase 0, to keep it under its size cap).
import { supabaseAdmin } from './supabase-admin.ts';
import { logger } from './logger.ts';
import type { TurnTimer } from './assistantTimings';

export interface AssistantToolContext {
  tenantId: string;
  userId: string;
  userRole: string;
  /** The employee the request is for (after a PIN switch, theirs) -- seen-permissions-fix-task.md Phase 5. */
  staffId?: string;
  /** seen-assistant-speed-task.md, phase 0: the turn's timer (permission and log time per tool). */
  timer?: Pick<TurnTimer, 'add'>;
}

/** How long fn took, added to the turn's timer under name. */
async function timed<T>(ctx: AssistantToolContext, name: string, fn: () => Promise<T>): Promise<T> {
  if (!ctx.timer) return fn();
  const started = performance.now();
  try { return await fn(); } finally { ctx.timer.add(name, performance.now() - started); }
}

// seen-permissions-fix-task.md Phase 5: the assistant answers with the same
// permissions as the rest of the system -- the database's
// app_effective_permissions for the employee the request is for (after a PIN
// switch, that employee), not a fixed list of "admin" roles nor its own
// reading of the roles table. The owner and the platform admin may do all.
export async function hasOperationalPermission(ctx: AssistantToolContext, permKey: string): Promise<boolean> {
  if (ctx.userRole === 'owner' || ctx.userRole === 'super_admin') return true;
  if (!ctx.staffId) return false;
  const staffId = ctx.staffId;
  return timed(ctx, 'tool.permission', () => loadPermission(staffId, permKey));
}

async function loadPermission(staffId: string, permKey: string): Promise<boolean> {
  try {
    const { loadEffectivePermissions } = await import('./middleware/requirePermission.ts');
    const map = await loadEffectivePermissions(staffId);
    return map[permKey] === true;
  } catch {
    return false;
  }
}

export async function logToolCall(
  ctx: AssistantToolContext,
  toolName: string,
  params: unknown,
  denied: boolean,
  denyReason?: string
) {
  return timed(ctx, 'tool.log', () => insertToolCall(ctx, toolName, params, denied, denyReason));
}

async function insertToolCall(
  ctx: AssistantToolContext,
  toolName: string,
  params: unknown,
  denied: boolean,
  denyReason?: string
) {
  try {
    await supabaseAdmin.from('assistant_tool_calls').insert({
      tenant_id: ctx.tenantId,
      user_id: ctx.userId,
      user_role: ctx.userRole,
      tool_name: toolName,
      params: params as any,
      denied,
      deny_reason: denyReason || null,
    });
  } catch (err) {
    logger.error({ err }, '[assistant_tool_calls] insert failed');
  }
}
