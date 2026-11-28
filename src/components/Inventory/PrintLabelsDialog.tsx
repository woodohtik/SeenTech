import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Barcode from 'react-barcode';
import { Printer, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { DialogFrame } from '../ui/DialogFrame';
import { useToast } from '../../contexts/ToastContext';
import { listVariants } from '../../services/variantService';
import { isValidEan13 } from '../../lib/barcode';
import { LABEL_SIZES, MAX_LABELS, labelsFor, type LabelSize } from '../../utils/labels';
import { printLabels, readLabelSize, saveLabelSize } from '../../utils/labelPrint';
import type { ProductVariant } from '../../types';

/**
 * Labels for a product and its colours (seen-open-verticals-task.md, wave 1,
 * fabric stores item 5): name, colour, price (per metre for cloth) and
 * barcode, on label paper. How many of each, the size (50x30 mm by default,
 * remembered on this device), a preview, and print.
 */
export function PrintLabelsDialog({ item, perMeter, currency, onClose }: {
  item: { id: string; name: string; pricePerUnit: number; barcode?: string | null };
  /** Cloth sold by length: the price reads «/م». */
  perMeter: boolean;
  currency: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { error: toastError } = useToast();
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({ base: 1 });
  const [size, setSize] = useState<LabelSize>(readLabelSize);
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listVariants(item.id).then((v) => {
      setVariants(v);
      // A product with colours: a label per colour by default, none for the product itself.
      if (v.length) setCounts(Object.fromEntries(v.map((x) => [x.id, 1])));
    }).catch(() => {});
  }, [item.id]);

  const labels = useMemo(() => labelsFor(item, variants, counts), [item, variants, counts]);
  const missingBarcode = labels.some((l) => !l.barcode);
  const rows = [{ key: 'base', label: t('inventory.labels.product_itself') }, ...variants.map((v) => ({ key: v.id, label: v.name }))];
  const price = (n: number) => `${n.toLocaleString(i18n.language, { maximumFractionDigits: 2 })} ${currency}${perMeter ? ` / ${t('inventory.labels.per_meter')}` : ''}`;

  const print = async () => {
    if (!labels.length || !sheet.current) return;
    saveLabelSize(size);
    const ok = await printLabels(sheet.current.innerHTML, size, i18n.dir() === 'rtl' ? 'rtl' : 'ltr');
    if (!ok) toastError(t('inventory.labels.print_failed'));
  };

  return (
    <DialogFrame onClose={onClose} labelledBy="labels-title"
      overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
      panelClassName="bg-surface w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="labels-title" className="text-lg font-black text-content">{t('inventory.labels.title')}</h2>
          <p className="text-sm text-content-muted mt-1">{item.name}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted">
          <X size={20} />
        </button>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-base font-bold text-content mb-2">{t('inventory.labels.how_many')}</legend>
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-3 min-h-12 px-4 rounded-xl border border-border">
            <label htmlFor={`lbl-${r.key}`} className="flex-1 min-w-0 text-sm font-bold text-content truncate">{r.label}</label>
            <input id={`lbl-${r.key}`} type="number" inputMode="numeric" min={0} max={MAX_LABELS} dir="ltr"
              value={counts[r.key] ?? 0}
              onChange={(e) => setCounts((c) => ({ ...c, [r.key]: Math.max(0, Math.min(MAX_LABELS, Math.floor(Number(e.target.value) || 0))) }))}
              className="w-20 h-10 px-2 rounded-lg border border-border bg-surface text-center font-bold text-content tabular-nums" />
          </div>
        ))}
      </fieldset>

      <fieldset>
        <legend className="text-base font-bold text-content mb-2">{t('inventory.labels.size')}</legend>
        <div className="flex flex-wrap gap-2">
          {LABEL_SIZES.map((s) => (
            <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)}
              className={cn('min-h-11 px-4 rounded-xl border-2 text-sm font-bold tabular-nums', size === s ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content')}>
              <bdi>{s.replace('x', '×')} {t('inventory.labels.mm')}</bdi>
            </button>
          ))}
        </div>
      </fieldset>

      {missingBarcode && <p className="text-sm font-bold text-warning">{t('inventory.labels.missing_barcode')}</p>}

      {/* The preview is what prints: its markup goes to the label pages. */}
      <div className="rounded-xl border border-dashed border-border p-3 bg-white overflow-x-auto">
        <div ref={sheet} className="flex flex-wrap gap-2 text-black">
          {labels.slice(0, MAX_LABELS).map((l, i) => (
            <div key={`${l.key}-${i}`} className="seen-label flex flex-col items-center justify-between text-center border border-black/20 rounded p-1 w-[189px] h-[113px]">
              <div className="l-name text-[11px] font-extrabold leading-tight line-clamp-2">{l.name}</div>
              {l.variant && <div className="l-meta text-[10px] font-bold">{l.variant}</div>}
              <div className="l-meta text-[10px] font-bold">{price(l.price)}</div>
              {l.barcode
                ? <Barcode value={l.barcode} format={isValidEan13(l.barcode) ? 'EAN13' : 'CODE128'} height={28} width={1.2} fontSize={9} margin={0} />
                : <div className="l-meta text-[10px]">—</div>}
            </div>
          ))}
        </div>
      </div>

      <button type="button" onClick={() => void print()} disabled={labels.length === 0}
        className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-brand text-white font-bold disabled:opacity-50">
        <Printer size={18} aria-hidden="true" />{t('inventory.labels.print', { count: labels.length })}
      </button>
    </DialogFrame>
  );
}
