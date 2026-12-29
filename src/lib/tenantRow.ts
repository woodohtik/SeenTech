/**
 * One read of the shop's tenants row for the burst of components that all
 * need it when the app opens (seen-performance-first-open-login-task.md
 * Phase 4.5): the header, the measurement unit, the setup checklist, the
 * vertical config and the dashboard used to read it separately, 5 requests
 * for one row. AuthContext seeds it from the identity response, so on a
 * normal open none of them reads it at all.
 *
 * Kept for 10 seconds only: long enough for the opening burst, short enough
 * that a change saved in Settings is read fresh by the next screen.
 * Returns the same `{ data, error }` shape a direct PostgREST read gives.
 */
import { supabase } from './supabase/client';
import { setShowcaseShop } from './showcaseShop';

type TenantRead = { data: Record<string, any> | null; error: any };

const TTL_MS = 10_000;
const cache = new Map<string, { at: number; read: Promise<TenantRead> }>();

export function readTenantRow(tenantId: string): Promise<TenantRead> {
  const hit = cache.get(tenantId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.read;
  const read: Promise<TenantRead> = Promise.resolve(
    supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
  ).then(({ data, error }) => {
    if (error) cache.delete(tenantId); // never keep a failure
    return { data: (data as any) ?? null, error };
  });
  cache.set(tenantId, { at: Date.now(), read });
  return read;
}

/** The row already in hand (from get_session_identity): no request needed. */
export function primeTenantRow(tenantId: string | null | undefined, row: Record<string, any> | null | undefined): void {
  if (!tenantId || !row) return;
  cache.set(tenantId, { at: Date.now(), read: Promise.resolve({ data: row, error: null }) });
}

/** After a write to the tenants row. */
export function forgetTenantRow(tenantId: string): void {
  cache.delete(tenantId);
}

/**
 * The test-data tools (seen-full-live-audit-2026-12-02-task.md, M9, question
 * 2): the «بيانات تجريبية» box of an order and of a customer, the customers'
 * «بيانات تجريبية» filter and the dashboard's «حذف البيانات التجريبية» were
 * shown to every shop. They carry `data-test-tool`, and the stylesheet hides
 * them unless the page has this class -- set only for a shop whose row is
 * flagged is_test (ours, for trials). Hidden by default: a shop whose row has
 * not loaded sees none of them.
 */
export function setTestTools(on: boolean): void {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('seen-test-tools', on);
}

/**
 * A shop not registered for VAT (seen-full-live-audit-2026-12-02-task.md,
 * M6): its sale was called «فاتورة ضريبية مبسطة» and its product form offered
 * «شامل الضريبة 15%». The page is flagged; the stylesheet hides what is
 * marked `data-vat-only` and shows what is marked `data-vat-off-only`.
 * A shop whose row has not loaded is treated as registered, as before.
 * seen-simplified-invoice-no-trn-task.md: only a shop that turned tax off itself
 * (is_tax_enabled false) -- a shop without a VAT number keeps «فاتورة ضريبية مبسطة».
 */
export function setVatOff(on: boolean): void {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('seen-vat-off', on);
}

/**
 * What only some shops see, from the shop's row: the test-data tools (a test shop, but not a
 * «محل عرض»: seen-showcase-shop-task.md, question 4), the showcase flag itself, and the VAT-off texts.
 */
export function applyShopFlags(row: Record<string, any>): void {
  setTestTools(row.is_test === true && row.is_showcase !== true);
  setShowcaseShop(row.is_showcase === true);
  setVatOff(row.is_tax_enabled === false);
}
