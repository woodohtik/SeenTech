import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { cn, formatCurrency } from '../../lib/utils';
import { describeKey, describeParams, offerName, offerStatus, type OfferDraft, type OfferRow, type OfferStatus } from '../../lib/offers/offerRules';
import OfferDialog from './OfferDialog';

/**
 * «العروض الترويجية» (seen-promotional-offers-task.md, phase 6): the shop's
 * offers in its order (the order is the priority, question 3), each with a
 * readable description, its dates and status, how often it was used and what
 * it took off; new ones from ready-made templates. settings.edit changes
 * them (question 10); without it the list is read-only.
 */
const ICON_BUTTON = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-[8px] border border-border text-content disabled:opacity-40';
const STATUS_TONE: Record<OfferStatus, string> = {
  active: 'bg-success/10 text-success',
  scheduled: 'bg-brand/10 text-brand',
  ended: 'bg-surface-muted text-content-muted',
  paused: 'bg-warning/10 text-warning',
};

export default function OffersSetting({ tenantId, canEdit }: { tenantId: string; canEdit: boolean }) {
  const { t, i18n } = useTranslation();
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [usage, setUsage] = useState<Record<string, { uses: number; total: number }>>({});
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [garmentTypes, setGarmentTypes] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [editing, setEditing] = useState<OfferRow | 'new' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [o, u] = await Promise.all([
      supabase.from('offers').select('*').eq('tenant_id', tenantId).order('sort').order('created_at'),
      supabase.rpc('app_offer_usage'),
    ]);
    if (!o.error) setOffers((o.data ?? []) as OfferRow[]);
    if (!u.error) setUsage(Object.fromEntries(((u.data ?? []) as { offer_id: string; uses: number; total: number }[]).map((x) => [x.offer_id, { uses: Number(x.uses), total: Number(x.total) }])));
  }, [tenantId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!editing) return;
    void (async () => {
      const [b, g, c] = await Promise.all([
        supabase.from('branches').select('id,name').eq('tenant_id', tenantId).order('name'),
        supabase.from('order_items').select('garment_type').eq('tenant_id', tenantId).not('garment_type', 'is', null).order('created_at', { ascending: false }).limit(500),
        supabase.from('inventory_items').select('category_key').eq('tenant_id', tenantId).not('category_key', 'is', null).limit(1000),
      ]);
      setBranches((b.data ?? []) as { id: string; name: string }[]);
      setGarmentTypes([...new Set(((g.data ?? []) as { garment_type: string }[]).map((x) => x.garment_type.trim()).filter(Boolean))].slice(0, 30));
      setCategories([...new Set(((c.data ?? []) as { category_key: string }[]).map((x) => x.category_key))]);
    })();
  }, [editing, tenantId]);

  const run = async (op: () => PromiseLike<{ error: unknown }>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const { error: e } = await op();
    setBusy(false);
    if (e) { setError(t('settings_page.offers.save_failed')); return false; }
    await load();
    return true;
  };

  const save = async (d: OfferDraft) => {
    const row = { ...d, name_ar: d.name_ar.trim(), license_no: d.license_no?.trim() || null, branch_ids: d.branch_ids?.length ? d.branch_ids : null };
    const ok = editing === 'new'
      ? await run(() => supabase.from('offers').insert({ ...row, tenant_id: tenantId, sort: (offers[offers.length - 1]?.sort ?? 0) + 1 }))
      : await run(() => supabase.from('offers').update(row).eq('id', (editing as OfferRow).id));
    if (ok) setEditing(null);
  };

  const move = async (i: number, dir: -1 | 1) => {
    const list = [...offers];
    [list[i], list[i + dir]] = [list[i + dir], list[i]];
    setOffers(list);
    await run(() => supabase.from('offers').upsert(list.map((o, k) => ({ ...o, sort: k + 1 }))));
  };

  const disabled = !canEdit || busy;
  const lang = i18n.language;

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-4 main-720:p-6" aria-labelledby="offers-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="offers-title" className="text-lg font-bold text-content">{t('settings_page.offers.title')}</h2>
          <p className="text-sm text-content-muted">{t('settings_page.offers.description')}</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => { setError(null); setEditing('new'); }}
            className="inline-flex h-12 items-center gap-2 rounded-[8px] bg-brand px-4 text-base font-semibold text-white"><Plus size={18} />{t('settings_page.offers.new')}</button>
        )}
      </div>
      {!canEdit && <p className="text-sm text-content-muted">{t('settings_page.offers.read_only')}</p>}
      {error && !editing && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}

      {offers.length === 0 ? (
        <p className="rounded-[8px] border border-dashed border-border p-4 text-base text-content-muted">{t('settings_page.offers.empty')}</p>
      ) : (
        <ol className="space-y-2">
          {offers.map((o, i) => {
            const status = offerStatus(o);
            const used = usage[o.id];
            return (
              <li key={o.id} className="flex flex-col gap-3 rounded-[8px] border border-border p-3 main-720:flex-row main-720:items-center">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-content">{offerName(o, lang)}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-sm font-semibold', STATUS_TONE[status])}>{t(`settings_page.offers.status.${status}`)}</span>
                  </div>
                  <p className="text-sm text-content">
                    {t(`settings_page.offers.describe.${describeKey(o)}`, describeParams(o))}، {t(`settings_page.offers.scope.${o.rule.scope.kind}`)}
                    {o.rule.scope.garmentType ? ` (${o.rule.scope.garmentType})` : ''}{o.rule.scope.categoryKey ? ` (${o.rule.scope.categoryKey})` : ''}
                  </p>
                  <p className="text-sm text-content-muted">
                    <span dir="ltr">{o.starts_on}</span> — {o.ends_on ? <span dir="ltr">{o.ends_on}</span> : t('settings_page.offers.open_ended')}
                    {' · '}{t('settings_page.offers.used', { count: used?.uses ?? 0, total: formatCurrency(used?.total ?? 0) })}
                  </p>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={ICON_BUTTON} disabled={disabled || i === 0} onClick={() => void move(i, -1)} aria-label={t('settings_page.offers.move_up')}><ChevronUp size={18} /></button>
                    <button type="button" className={ICON_BUTTON} disabled={disabled || i === offers.length - 1} onClick={() => void move(i, 1)} aria-label={t('settings_page.offers.move_down')}><ChevronDown size={18} /></button>
                    <button type="button" className={ICON_BUTTON} disabled={disabled} onClick={() => void run(() => supabase.from('offers').update({ is_active: !o.is_active }).eq('id', o.id))}
                      aria-label={o.is_active ? t('settings_page.offers.pause') : t('settings_page.offers.resume')}>{o.is_active ? <Pause size={18} /> : <Play size={18} />}</button>
                    <button type="button" className={ICON_BUTTON} disabled={disabled} onClick={() => { setError(null); setEditing(o); }} aria-label={t('common.edit')}><Pencil size={18} /></button>
                    {confirmDelete === o.id ? (
                      <button type="button" disabled={disabled} onClick={() => void run(() => supabase.from('offers').delete().eq('id', o.id)).then(() => setConfirmDelete(null))}
                        className="min-h-11 rounded-[8px] bg-danger px-3 text-sm font-semibold text-white">{t('settings_page.offers.confirm_delete')}</button>
                    ) : (
                      <button type="button" className={ICON_BUTTON} disabled={disabled} onClick={() => setConfirmDelete(o.id)} aria-label={t('common.delete')}><Trash2 size={18} /></button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {editing && (
        <OfferDialog
          initial={editing === 'new' ? null : { name_ar: editing.name_ar, name_en: editing.name_en, name_ur: editing.name_ur, kind: editing.kind, rule: editing.rule,
            starts_on: editing.starts_on, ends_on: editing.ends_on, branch_ids: editing.branch_ids, license_no: editing.license_no, is_active: editing.is_active }}
          branches={branches} garmentTypes={garmentTypes} categories={categories} busy={busy} error={error}
          onClose={() => setEditing(null)} onSave={(d) => void save(d)}
        />
      )}
    </section>
  );
}
