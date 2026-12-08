/**
 * Whether the assistant can answer at all: the provider the chat route would
 * use has a saved, configured key. Mirrors the candidate list in POST
 * /api/chat, so the launcher is shown exactly when a question could get past
 * the 503 "not configured" refusal.
 *
 * One provider at a time (seen-legal-final-decisions-2026-12-07.md, decision
 * 15): a question goes to the active provider only. It used to go on to the
 * providers in fallback_order when the active one failed -- to a company the
 * shop's owner was never told about. The saved order is not read any more.
 */
export function candidateProviderKeys(settings: { active_provider?: string | null; fallback_order?: unknown }): string[] {
  return typeof settings.active_provider === 'string' && settings.active_provider.length > 0 ? [settings.active_provider] : [];
}

export function hasReadyProvider(
  settings: { active_provider?: string | null; fallback_order?: unknown },
  credRows: ReadonlyArray<{ provider_key: string; is_configured?: boolean | null; api_key_encrypted?: string | null }> | null | undefined,
): boolean {
  const keys = new Set(candidateProviderKeys(settings));
  return (credRows || []).some((c) => keys.has(c.provider_key) && Boolean(c.is_configured) && Boolean(c.api_key_encrypted));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Whether the signed-in person belongs to a shop the assistant can serve.
 * Shops have UUID ids; the platform team's accounts carry the marker
 * "saas_management" instead, which has no shop data and would fail every
 * uuid comparison (22P02) -- so they simply get no assistant.
 */
export function isShopTenantId(tenantId: unknown): tenantId is string {
  return typeof tenantId === 'string' && UUID.test(tenantId);
}
