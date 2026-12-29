// Salem's reminders (seen-salem-employee-task.md, phase 4, item 6). setReminder is the one thing he writes in the
// database himself: a reminder for the person who asked and no one else, at most 20 waiting. It arrives with
// his own messages (salemNudgeRun.ts) at its time if the system is open, or when it is opened next.
// cancelReminder takes back the newest waiting one, or the one whose words were given.
import { supabaseAdmin } from './supabase-admin.ts';
import { sanitizeForOrFilter } from './assistantToolInput.ts';
import { logToolCall, type AssistantToolContext } from './assistantToolGuard.ts';

export const REMINDER_LIMIT = 20;
const MAX_AHEAD_MS = 30 * 86_400_000;
const RIYADH_OFFSET_MS = 3 * 3_600_000; // Saudi Arabia keeps +03:00 all year

/** «2026-12-29T17:00» in Riyadh as a moment; null when it is not a time, already gone, or over 30 days ahead. */
export function parseRiyadhTime(local: string, now: Date = new Date()): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  const at = new Date(Date.UTC(y, mo - 1, d, h, mi) - RIYADH_OFFSET_MS);
  if (at.getUTCDate() !== new Date(Date.UTC(y, mo - 1, d)).getUTCDate() && h >= 3) return null; // 31 Feb and the like
  if (at.getTime() <= now.getTime() || at.getTime() - now.getTime() > MAX_AHEAD_MS) return null;
  return at;
}

const SAY = {
  noWho: 'ما أقدر أحفظ تذكير لهذا الحساب.',
  badTime: 'الوقت مو واضح أو فات. اسأل الموظف: أي ساعة؟',
  full: `عندك ${REMINDER_LIMIT} تذكير ما جا وقتها. الغ واحد منها قبل.`,
  none: 'ما لقيت تذكير بهذا الكلام.',
};

export function buildReminderTools(ctx: AssistantToolContext, z: any, tool: any) {
  const who = () => (ctx.staffId ? { tenant_id: ctx.tenantId, staff_id: ctx.staffId } : null);

  const setReminder = tool({
    description: 'حط تذكير للموظف اللي يكلمك (له هو بس): النص والوقت بتوقيت الرياض. لو الوقت مو واضح لا تستدعها، اسأله: أي ساعة؟',
    inputSchema: z.object({
      text: z.string().min(1).max(200).describe('وش يتذكر، بكلامه، مثل: تكلم أبو فهد'),
      at: z.string().describe('الوقت بتوقيت الرياض بالشكل 2026-12-29T17:00'),
    }),
    execute: async ({ text, at }: { text: string; at: string }) => {
      const owner = who();
      if (!owner) return { saved: false, message: SAY.noWho };
      const due = parseRiyadhTime(at);
      if (!due) return { saved: false, message: SAY.badTime };
      const { count, error: countErr } = await supabaseAdmin.from('salem_reminders')
        .select('id', { count: 'exact', head: true })
        .match(owner).is('delivered_at', null).is('cancelled_at', null);
      if (countErr) throw new Error(countErr.message);
      if ((count ?? 0) >= REMINDER_LIMIT) return { saved: false, message: SAY.full };
      const { error } = await supabaseAdmin.from('salem_reminders').insert({ ...owner, body: text.trim(), due_at: due.toISOString() });
      if (error) throw new Error(error.message);
      await logToolCall(ctx, 'setReminder', { at }, false);
      return { saved: true, at };
    },
  });

  const cancelReminder = tool({
    description: 'الغ تذكير حطيته للموظف: اللي فيه هالكلام، أو آخر واحد لو ما حدد.',
    inputSchema: z.object({ text: z.string().max(200).optional().describe('كلمة من نص التذكير') }),
    execute: async ({ text }: { text?: string }) => {
      const owner = who();
      if (!owner) return { cancelled: false, message: SAY.noWho };
      let q = supabaseAdmin.from('salem_reminders').select('id, body')
        .match(owner).is('delivered_at', null).is('cancelled_at', null);
      if (text?.trim()) q = q.ilike('body', `%${sanitizeForOrFilter(text.trim())}%`);
      const { data, error } = await q.order('created_at', { ascending: false }).limit(1);
      if (error) throw new Error(error.message);
      const found = (data ?? [])[0];
      if (!found) return { cancelled: false, message: SAY.none };
      const { error: upErr } = await supabaseAdmin.from('salem_reminders').update({ cancelled_at: new Date().toISOString() }).eq('id', found.id).match(owner);
      if (upErr) throw new Error(upErr.message);
      await logToolCall(ctx, 'cancelReminder', {}, false);
      return { cancelled: true, text: found.body };
    },
  });

  return { setReminder, cancelReminder };
}
