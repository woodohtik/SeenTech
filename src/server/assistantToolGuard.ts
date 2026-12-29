// The assistant tools' permission check and their audit row
// (assistant_tool_calls), moved out of assistantTools.ts (seen-assistant-speed-task.md,
// phase 0). Phase 3: permissions read once per question; rows written after the reply.
import { supabaseAdmin } from './supabase-admin.ts';
import { logger } from './logger.ts';
import type { TurnTimer } from './assistantTimings';
import type { Switches } from './assistantControls.ts';

export interface AssistantToolContext {
  tenantId: string;
  userId: string;
  userRole: string;
  /** The employee the request is for (after a PIN switch, theirs) -- seen-permissions-fix-task.md Phase 5. */
  staffId?: string;
  /** seen-assistant-speed-task.md, phase 0: the turn's timer (permission and log time per tool). */
  timer?: Pick<TurnTimer, 'add'>;
  /** Phase 3: the employee's permissions, read once per question (filled on first use). */
  permissions?: Promise<Record<string, boolean>>;
  /** Phase 3 (founder question 4): the audit rows, kept during the reply and written by flushToolCalls. */
  toolLog?: ToolCallRow[];
  /** seen-assistant-admin-task.md, phase 3: the founder's tool switches (assistant_settings). */
  switches?: Switches;
}

export type ToolCallRow = {
  tenant_id: string; user_id: string; user_role: string; tool_name: string;
  params: any; denied: boolean; deny_reason: string | null;
};
export const newToolCallLog = (): ToolCallRow[] => [];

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
  // Phase 3: one read per question, shared by every tool (a failed read refuses all).
  ctx.permissions ??= loadPermissions(staffId);
  const map = await timed(ctx, 'tool.permission', () => ctx.permissions as Promise<Record<string, boolean>>);
  return map[permKey] === true;
}

async function loadPermissions(staffId: string): Promise<Record<string, boolean>> {
  try {
    const { loadEffectivePermissions } = await import('./middleware/requirePermission.ts');
    return await loadEffectivePermissions(staffId);
  } catch {
    return {};
  }
}

export async function logToolCall(
  ctx: AssistantToolContext,
  toolName: string,
  params: unknown,
  denied: boolean,
  denyReason?: string
) {
  const row: ToolCallRow = {
    tenant_id: ctx.tenantId,
    user_id: ctx.userId,
    user_role: ctx.userRole,
    tool_name: toolName,
    params: params as any,
    denied,
    deny_reason: denyReason || null,
  };
  if (ctx.toolLog) { ctx.toolLog.push(row); return; }
  return timed(ctx, 'tool.log', () => insertToolCalls([row]));
}

/** Phase 3: the rows kept during the reply, in one insert; the log is emptied. */
export async function flushToolCalls(ctx: AssistantToolContext): Promise<void> {
  const rows = ctx.toolLog?.splice(0) ?? [];
  if (rows.length) await insertToolCalls(rows);
}

async function insertToolCalls(rows: ToolCallRow[]) {
  try {
    const { error } = await supabaseAdmin.from('assistant_tool_calls').insert(rows.length === 1 ? rows[0] : rows);
    if (error) logger.error({ err: error }, '[assistant_tool_calls] insert failed');
  } catch (err) {
    logger.error({ err }, '[assistant_tool_calls] insert failed');
  }
}
