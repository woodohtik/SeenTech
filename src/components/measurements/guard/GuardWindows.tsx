import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { TriangleAlert } from 'lucide-react';
import { DialogFrame } from '../../ui/DialogFrame';
import { isRtlLang } from '../../../lib/direction';
import { withFigures } from './Figures';
import { displayUnitToCm, formatMeasurement, unitLabelKey } from '../../../utils/measurementUnits';
import type { GuardWarning } from '../../../utils/measurementGuard';
import type { MeasureGuard } from './useMeasureGuard';

/**
 * The guard's two windows (seen-measure-guard-task.md, phase 2):
 *  - by a field: «{الخانة}» غير معتاد, a line per reason, the suggestion and
 *    «الرقم صحيح» (as the note's window: closed by Esc or a press outside);
 *  - at «موافق»: every unusual measurement with its number, reasons and
 *    suggestion, then «رجوع للتعديل» and «المقاسات صحيحة، احفظ».
 * The customer's link says it its own way («تأكد من هذا المقاس»).
 */
const figure = (text: string) => `⁦${text}⁩`;

export function FixButtons({ guard, k, list, keep, after }: { guard: MeasureGuard; k: string; list: GuardWarning[]; keep?: boolean; after?: () => void }) {
  const { t } = useTranslation();
  const offered = list.filter((w, i) => w.fix !== undefined && list.findIndex((x) => x.fix === w.fix) === i);
  const label = (w: GuardWarning) => {
    const value = figure(formatMeasurement(displayUnitToCm(w.fix!, guard.unit), guard.unit));
    if (w.kind === 'unit') return t('measurements.guard.fix_unit', { value, unit: t(unitLabelKey(guard.unit)) });
    return t(w.kind === 'decimal' ? 'measurements.guard.fix_decimal' : 'measurements.guard.fix_change', { value });
  };
  if (!offered.length && !keep) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {offered.map((w) => (
        <button key={w.kind} type="button" data-guard-fix={k} onClick={() => { guard.fix(k, w.fix!); after?.(); }}
          className="min-h-10 rounded-[10px] border-[1.5px] border-brand bg-surface px-3 text-sm font-bold text-brand hover:bg-brand/5">
          {withFigures(label(w))}
        </button>
      ))}
      {keep && (
        <button type="button" data-guard-keep={k} onClick={() => guard.keep(k)}
          className="min-h-10 rounded-[10px] border-[1.5px] border-border bg-surface px-3 text-sm font-bold text-content-muted hover:text-content">
          {t('measurements.guard.keep')}
        </button>
      )}
    </div>
  );
}

export function Reasons({ guard, k, list }: { guard: MeasureGuard; k: string; list: GuardWarning[] }) {
  const { t } = useTranslation();
  const typed = guard.typedOf(k);
  const field = guard.fieldOf[k];
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-content">
      {typed !== undefined && field && (
        <li>{withFigures(t('measurements.guard.typed', { value: figure(formatMeasurement(typed, guard.unit)), max: figure(formatMeasurement(field.maxCm, guard.unit)) }))}</li>
      )}
      {list.map((w, i) => <li key={i}>{withFigures(w.message)}</li>)}
    </ul>
  );
}

const WIDTH = 300;

export function GuardPopover({ guard, at }: { guard: MeasureGuard; at: { key: string; anchor: HTMLElement } }) {
  const { t, i18n } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const list = guard.shown[at.key] ?? [];
  useLayoutEffect(() => {
    const r = at.anchor.getBoundingClientRect();
    const h = box.current?.offsetHeight ?? 160;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - WIDTH / 2, window.innerWidth - WIDTH - 8));
    const below = r.bottom + 6;
    const top = below + h <= window.innerHeight - 8 ? below : Math.max(8, r.top - h - 6);
    setPos({ left, top });
  }, [at.anchor, list.length]);

  const close = useRef(guard.close);
  useEffect(() => { close.current = guard.close; });
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (box.current?.contains(target) || at.anchor.contains(target)) return;
      close.current();
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current(); } };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', esc, true); };
  }, [at.anchor]);

  const title = guard.audience === 'customer' ? t('measurements.guard.title_customer') : t('measurements.guard.title', { name: guard.labelOf(at.key) });
  return createPortal(
    <div ref={box} role="dialog" aria-label={title} data-guard-popover={at.key} dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      className="fixed z-[120] flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 text-start shadow-[var(--seen-shadow-float)]"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? 0, width: WIDTH }}>
      <p className="m-0 flex items-center gap-1.5 font-heading text-[15px] font-black text-warning">
        <TriangleAlert size={18} aria-hidden="true" />{title}
      </p>
      <Reasons guard={guard} k={at.key} list={list} />
      <FixButtons guard={guard} k={at.key} list={list} keep />
    </div>,
    document.body,
  );
}

export function GuardDialog({ guard }: { guard: MeasureGuard }) {
  const { t, i18n } = useTranslation();
  const { warnings, keys } = guard.asked();
  const customer = guard.audience === 'customer';
  // Every one fixed from here: saved straight away.
  const empty = keys.length === 0;
  useEffect(() => { if (empty) guard.confirmed(); });
  if (empty) return null;
  return (
    <DialogFrame onClose={guard.back} labelledBy="measure-guard-title" dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      overlayClassName="flex items-center justify-center p-4"
      panelClassName="flex max-h-[calc(100dvh-32px)] w-full max-w-[480px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
      <header className="border-b border-border px-4 py-3">
        <h2 id="measure-guard-title" className="m-0 flex items-center gap-2 font-heading text-lg font-black text-warning">
          <TriangleAlert size={20} aria-hidden="true" />
          {customer ? t('measurements.guard.dialog_title_customer') : t('measurements.guard.dialog_title', { count: keys.length })}
        </h2>
        <p className="m-0 mt-0.5 text-sm text-content-muted">{t(customer ? 'measurements.guard.dialog_hint_customer' : 'measurements.guard.dialog_hint')}</p>
      </header>
      <div className="flex flex-col gap-2.5 overflow-auto px-4 py-2.5">
        {keys.map((k) => (
          <div key={k} data-guard-row={k} className="flex flex-col gap-1.5 rounded-xl border border-warning/40 bg-[var(--seen-warning-bg)] px-2.5 py-2">
            <div className="flex justify-between gap-2 font-bold text-content">
              <span>{guard.labelOf(k)}</span>
              <span dir="ltr" className="font-heading tabular-nums">{formatMeasurement(guard.cmOf(k), guard.unit)}</span>
            </div>
            <Reasons guard={guard} k={k} list={warnings[k]} />
            <FixButtons guard={guard} k={k} list={warnings[k]} />
          </div>
        ))}
      </div>
      <footer className="flex flex-wrap gap-2 border-t border-border px-4 py-2.5">
        <button type="button" data-guard-save="" onClick={guard.confirmed} className="min-h-11 rounded-[10px] bg-brand px-4 font-bold text-white hover:bg-brand/90">
          {t(customer ? 'measurements.guard.dialog_save_customer' : 'measurements.guard.dialog_save')}
        </button>
        <button type="button" data-guard-back="" onClick={guard.back} className="min-h-11 rounded-[10px] border-[1.5px] border-border px-4 font-bold text-content">
          {t('measurements.guard.dialog_back')}
        </button>
      </footer>
    </DialogFrame>
  );
}
