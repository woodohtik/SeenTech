/**
 * The smart assistant is locked for a shop until its owner turns it on, after
 * the notice that names the provider and the country
 * (seen-legal-final-decisions-2026-12-07.md, decision 15; the table is
 * assistant_opt_in_events, written only by set_assistant_opt_in()).
 *
 * A shop's state is its last line. It counts only for the provider that is
 * active now: the notice named one company, so a change of provider asks the
 * owner again.
 */
type LastLine = { enabled?: boolean | null; provider?: string | null } | null | undefined;

export function isOptedIn(last: LastLine, activeProvider: string | null | undefined): boolean {
  return Boolean(last?.enabled) && Boolean(activeProvider) && last?.provider === activeProvider;
}

/**
 * Whether the person asking is the shop's owner. On a shared device the account
 * is the owner's but the person may be an employee who unlocked it by PIN
 * (authMiddleware sets deviceStaffId then): only the owner's own PIN session counts.
 * set_assistant_opt_in() holds the same rule in the database.
 */
export function canOwnerOptIn(who: { ownerUid?: string | null; uid?: string | null; staffId?: string | null; deviceStaffId?: string | null }): boolean {
  if (!who.ownerUid || who.ownerUid !== who.uid) return false;
  return !who.deviceStaffId || who.staffId === who.deviceStaffId;
}

// The company a question goes to, as the privacy policy's table names it.
const COMPANY: Record<string, string> = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Google', groq: 'Groq' };

/** The company's name for the notice, or null for a provider the policy does not name. */
export function providerCompany(providerKey: string | null | undefined): string | null {
  return (providerKey && COMPANY[providerKey]) || null;
}

type Db = { from: (table: string) => any };

/** Whether the shop's owner has turned the assistant on for the active provider. A failed read is "no". */
export async function readOptIn(db: Db, tenantId: string, activeProvider: string | null | undefined): Promise<boolean> {
  const { data, error } = await db.from('assistant_opt_in_events')
    .select('enabled, provider').eq('tenant_id', tenantId).order('id', { ascending: false }).limit(1).maybeSingle();
  if (error) return false;
  return isOptedIn(data, activeProvider);
}
