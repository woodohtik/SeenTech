import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calculator } from 'lucide-react';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import {
  CURTAIN_HEADINGS, DEFAULT_CURTAIN_HEMS, computeCurtain, headingFullness,
  type CurtainHeading, type CurtainHems, type CurtainInput, type CurtainLayerSpec,
} from '../../utils/curtainCalc';

/** The shop's hem defaults (curtain_settings), else 15 / 20 / 5 cm. */
export function useCurtainHems(tenantId: string | null | undefined, enabled = true): CurtainHems {
  const [hems, setHems] = useState<CurtainHems>(DEFAULT_CURTAIN_HEMS);
  useEffect(() => {
    if (!tenantId || !enabled) return;
    let live = true;
    supabase.from('curtain_settings').select('top_hem_cm, bottom_hem_cm, side_hem_cm').eq('tenant_id', tenantId).maybeSingle()
      .then(({ data, error }) => {
        if (live && !error && data) setHems({ top: Number(data.top_hem_cm), bottom: Number(data.bottom_hem_cm), side: Number(data.side_hem_cm) });
      });
    return () => { live = false; };
  }, [tenantId, enabled]);
  return hems;
}

const layer = (heading: CurtainHeading, fabricWidthCm: number): CurtainLayerSpec => ({ heading, fullness: headingFullness(heading), fabricWidthCm, patternRepeatCm: 0 });

/**
 * The curtain calculator inside a «ستارة» line (seen-open-verticals-task.md,
 * wave 2, item 3): the opening, the height, and per layer (one, or a sheer
 * and a blackout) the heading, fullness, cloth width and pattern repeat. It
 * shows each layer's widths, drop and metres, and puts a layer's metres on
 * the line's fabric. Saved on the line (attributes.curtain).
 */
export function CurtainCalculator({ index, value, hems, fabricWidthCm, onChange, onApplyMeters }: {
  index: number;
  value: CurtainInput | null | undefined;
  hems: CurtainHems;
  /** The line's cloth width, when its fabric has one. */
  fabricWidthCm: number | null;
  onChange: (next: CurtainInput) => void;
  onApplyMeters: (meters: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const v: CurtainInput = value && Array.isArray(value.layers) && value.layers.length
    ? { ...value, hems }
    : { openingWidthCm: 0, heightCm: 0, hems, layers: [layer('pleat', fabricWidthCm || 140)] };
  const result = computeCurtain(v);
  const set = (patch: Partial<CurtainInput>) => onChange({ ...v, ...patch });
  const setLayer = (i: number, patch: Partial<CurtainLayerSpec>) => set({ layers: v.layers.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const twoLayers = v.layers.length === 2;
  const num = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 2 });
  const input = 'w-full h-12 px-3 rounded-xl border border-border bg-surface text-center font-bold text-content tabular-nums';
  const label = 'block text-sm font-bold text-content';
  const id = (k: string) => `curtain-${index}-${k}`;

  return (
    <div className="main-720:col-span-4 mt-2 p-4 rounded-2xl border border-brand/20 bg-brand/5 space-y-4" data-testid="curtain-calculator">
      <h5 className="font-black text-content flex items-center gap-2"><Calculator size={16} className="text-brand" aria-hidden="true" />{t('orders.curtain.title')}</h5>
      <div className="grid grid-cols-2 main-720:grid-cols-4 gap-3">
        <div className="space-y-1">
          <label htmlFor={id('w')} className={label}>{t('orders.curtain.opening_width')}</label>
          <input id={id('w')} type="number" inputMode="decimal" min={0} dir="ltr" value={v.openingWidthCm || ''} onChange={(e) => set({ openingWidthCm: Number(e.target.value) })} className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor={id('h')} className={label}>{t('orders.curtain.height')}</label>
          <input id={id('h')} type="number" inputMode="decimal" min={0} dir="ltr" value={v.heightCm || ''} onChange={(e) => set({ heightCm: Number(e.target.value) })} className={input} />
        </div>
        <div className="space-y-1 col-span-2">
          <span className={label}>{t('orders.curtain.layers')}</span>
          <div className="flex gap-2">
            {[1, 2].map((n) => (
              <button key={n} type="button" aria-pressed={v.layers.length === n}
                onClick={() => set({ layers: n === 1 ? [v.layers[0]] : [v.layers[0], v.layers[1] || layer('sheer', 300)] })}
                className={cn('flex-1 min-h-12 px-3 rounded-xl border-2 text-sm font-bold', v.layers.length === n ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content bg-surface')}>
                {t(n === 1 ? 'orders.curtain.one_layer' : 'orders.curtain.two_layers')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {v.layers.map((l, i) => {
        const r = result.layers[i];
        return (
          <fieldset key={i} className="space-y-3 p-3 rounded-xl bg-surface border border-border">
            {twoLayers && <legend className="px-1 text-sm font-black text-content">{t('orders.curtain.layer_n', { n: i + 1 })}</legend>}
            <div className="grid grid-cols-2 main-720:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label htmlFor={id(`heading-${i}`)} className={label}>{t('orders.curtain.heading_label')}</label>
                <select id={id(`heading-${i}`)} value={l.heading}
                  onChange={(e) => { const h = e.target.value as CurtainHeading; setLayer(i, { heading: h, fullness: headingFullness(h) }); }}
                  className="w-full h-12 px-3 rounded-xl border border-border bg-surface font-bold text-content">
                  {CURTAIN_HEADINGS.map((h) => <option key={h.key} value={h.key}>{t(`orders.curtain.heading.${h.key}`)}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor={id(`fullness-${i}`)} className={label}>{t('orders.curtain.fullness')}</label>
                <input id={id(`fullness-${i}`)} type="number" inputMode="decimal" min={1} max={4} step={0.1} dir="ltr" value={l.fullness || ''}
                  onChange={(e) => setLayer(i, { fullness: Number(e.target.value) })} className={input} />
              </div>
              <div className="space-y-1">
                <label htmlFor={id(`fw-${i}`)} className={label}>{t('orders.curtain.fabric_width')}</label>
                <input id={id(`fw-${i}`)} type="number" inputMode="decimal" min={0} dir="ltr" value={l.fabricWidthCm || ''}
                  onChange={(e) => setLayer(i, { fabricWidthCm: Number(e.target.value) })} className={input} />
              </div>
              <div className="space-y-1">
                <label htmlFor={id(`repeat-${i}`)} className={label}>{t('orders.curtain.repeat')}</label>
                <input id={id(`repeat-${i}`)} type="number" inputMode="decimal" min={0} dir="ltr" value={l.patternRepeatCm || ''} placeholder="0"
                  onChange={(e) => setLayer(i, { patternRepeatCm: Number(e.target.value) })} className={input} />
              </div>
            </div>
            {r ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2" data-testid={`curtain-result-${i}`}>
                <span className="text-sm font-bold text-content-muted">
                  {t(r.method === 'wide' ? 'orders.curtain.result_wide' : 'orders.curtain.result_drops', { widths: r.widths, drop: num(r.cutDropCm), width: num(r.totalWidthCm) })}
                </span>
                <span className="font-black text-content tabular-nums">{t('orders.curtain.meters', { meters: num(r.meters) })}</span>
                <button type="button" onClick={() => onApplyMeters(r.meters)}
                  className="ms-auto min-h-11 px-4 rounded-xl bg-brand text-white text-sm font-bold">{t('orders.curtain.apply')}</button>
              </div>
            ) : <p className="text-sm text-content-muted">{t('orders.curtain.fill_in')}</p>}
          </fieldset>
        );
      })}

      {result.layers.some(Boolean) && (
        <p className="text-sm font-bold text-content">
          {twoLayers && <>{t('orders.curtain.total', { meters: num(result.totalMeters) })} · </>}
          {t('orders.curtain.rail', { meters: num(result.railMeters) })}
          <span className="text-content-muted"> · {t('orders.curtain.hems_note', { top: hems.top, bottom: hems.bottom, side: hems.side })}</span>
        </p>
      )}
    </div>
  );
}
