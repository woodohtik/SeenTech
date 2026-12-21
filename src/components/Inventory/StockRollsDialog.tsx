import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Printer, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { DialogFrame } from '../ui/DialogFrame';
import { LabelSheet } from '../printing/LabelSheet';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { listVariants } from '../../services/variantService';
import { effectiveVariantPrice } from '../../utils/variantRows';
import { rollLabels, type StockRoll } from '../../utils/stockRolls';
import { printLabels, readLabelSize } from '../../utils/labelPrint';
import type { ProductVariant } from '../../types';
import { NumberField } from '../ui/NumberField';

/**
 * A cloth's rolls (seen-open-verticals-task.md, wave 1, fabric stores items 2
 * and 5): each roll with what is left of it, the age of it, a roll already in
 * stock recorded, and a label per roll (its own barcode: scanning it at the
 * POS takes the metres off that roll).
 */
export function StockRollsDialog({ item, currency, canEdit, onClose }: {
  item: { id: string; name: string; pricePerUnit: number };
  currency: string;
  canEdit: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { success, handleError, error: toastError } = useToast();
  const [rolls, setRolls] = useState<StockRoll[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [showFinished, setShowFinished] = useState(false);
  const [meters, setMeters] = useState('');
  const [variantId, setVariantId] = useState('');
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const sheet = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('stock_rolls')
      .select('id, barcode, variant_id, original_meters, remaining_meters, received_at')
      .eq('item_id', item.id).order('received_at');
    if (error) return;
    const list = (data || []).map((r: any) => ({ id: r.id, barcode: r.barcode, variantId: r.variant_id, original: Number(r.original_meters), remaining: Number(r.remaining_meters), receivedAt: r.received_at }));
    setRolls(list);
    setPicked(new Set(list.filter((r) => r.remaining > 0).map((r) => r.id)));
  }, [item.id]);
  useEffect(() => { void load(); listVariants(item.id).then(setVariants).catch(() => {}); }, [load, item.id]);

  const variantName = (id: string | null) => (id ? variants.find((v) => v.id === id)?.name || '' : '');
  const priceOf = (id: string | null) => {
    const v = id ? variants.find((x) => x.id === id) : undefined;
    return v ? effectiveVariantPrice(item.pricePerUnit, v) : item.pricePerUnit;
  };
  const shown = rolls.filter((r) => showFinished || r.remaining > 0);
  const labels = useMemo(() => rollLabels(item.name, rolls.filter((r) => picked.has(r.id)), variantName, priceOf, t('inventory.rolls.meters_short')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rolls, picked, variants, item.name, item.pricePerUnit]);
  const price = (n: number) => `${n.toLocaleString(i18n.language, { maximumFractionDigits: 2 })} ${currency} / ${t('inventory.labels.per_meter')}`;
  const ageDays = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

  const add = async () => {
    const m = Number(meters.replace(',', '.'));
    if (!(m > 0) || saving) return;
    setSaving(true);
    try {
      const { error } = await supabase.rpc('add_stock_roll', { p_item_id: item.id, p_variant_id: variantId || null, p_meters: m });
      if (error) throw error;
      success(t('inventory.rolls.added'));
      setMeters('');
      await load();
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  const print = async () => {
    if (!labels.length || !sheet.current) return;
    const ok = await printLabels(sheet.current.innerHTML, readLabelSize(), i18n.dir() === 'rtl' ? 'rtl' : 'ltr');
    if (!ok) toastError(t('inventory.labels.print_failed'));
  };

  return (
    <DialogFrame onClose={onClose} labelledBy="rolls-title"
      overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
      panelClassName="bg-surface w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="rolls-title" className="text-lg font-black text-content">{t('inventory.rolls.title')}</h2>
          <p className="text-sm text-content-muted mt-1">{item.name}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted">
          <X size={20} />
        </button>
      </div>

      {shown.length === 0 && <p className="text-sm text-content-muted">{t('inventory.rolls.none')}</p>}
      <ul className="space-y-2" data-testid="stock-rolls">
        {shown.map((r) => (
          <li key={r.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 min-h-12 px-4 py-2 rounded-xl border', r.remaining > 0 ? 'border-border' : 'border-border/50 opacity-60')}>
            <input type="checkbox" aria-label={t('inventory.rolls.pick', { barcode: r.barcode })} checked={picked.has(r.id)} disabled={r.remaining <= 0}
              onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.id); else n.delete(r.id); return n; })}
              className="w-5 h-5 accent-brand" />
            <bdi className="font-bold text-content tabular-nums">{r.remaining} / {r.original} {t('inventory.rolls.meters_short')}</bdi>
            {variantName(r.variantId) && <span className="text-sm font-bold text-content-muted">{variantName(r.variantId)}</span>}
            <span className="text-sm text-content-muted">{t('inventory.rolls.age', { days: ageDays(r.receivedAt) })}</span>
            <bdi className="ms-auto text-sm text-content-muted tabular-nums" dir="ltr">{r.barcode}</bdi>
          </li>
        ))}
      </ul>
      {rolls.some((r) => r.remaining <= 0) && (
        <label className="flex items-center gap-2 min-h-11 text-sm font-bold text-content cursor-pointer">
          <input type="checkbox" checked={showFinished} onChange={(e) => setShowFinished(e.target.checked)} className="w-5 h-5 accent-brand" />
          {t('inventory.rolls.show_finished')}
        </label>
      )}

      {canEdit && (
        <div className="space-y-2 p-4 rounded-xl bg-surface-muted/50 border border-border">
          <p className="text-sm font-bold text-content">{t('inventory.rolls.add_title')}</p>
          <p className="text-sm text-content-muted">{t('inventory.rolls.add_hint')}</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label htmlFor="roll-meters" className="block text-sm font-bold text-content">{t('inventory.rolls.length')}</label>
              <NumberField id="roll-meters" kind="quantity" value={meters === '' ? null : Number(meters)} onValueChange={(n) => setMeters(n === null ? '' : String(n))}
                className="w-28 h-12 px-3 rounded-xl border border-border bg-surface text-center font-bold text-content tabular-nums" />
            </div>
            {variants.length > 0 && (
              <div className="space-y-1">
                <label htmlFor="roll-variant" className="block text-sm font-bold text-content">{t('inventory.rolls.colour')}</label>
                <select id="roll-variant" value={variantId} onChange={(e) => setVariantId(e.target.value)}
                  className="h-12 px-3 rounded-xl border border-border bg-surface font-bold text-content">
                  <option value="">{t('inventory.labels.product_itself')}</option>
                  {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
            )}
            <button type="button" onClick={() => void add()} disabled={!(Number(meters.replace(',', '.')) > 0) || saving}
              className="min-h-12 px-5 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('inventory.rolls.add')}</button>
          </div>
        </div>
      )}

      {labels.length > 0 && (
        <>
          <div className="rounded-xl border border-dashed border-border p-3 bg-white overflow-x-auto">
            <LabelSheet ref={sheet} labels={labels} price={price} />
          </div>
          <button type="button" onClick={() => void print()}
            className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-brand text-white font-bold">
            <Printer size={18} aria-hidden="true" />{t('inventory.labels.print', { count: labels.length })}
          </button>
        </>
      )}
    </DialogFrame>
  );
}
