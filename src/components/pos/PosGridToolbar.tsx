import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpDown, Check, LayoutGrid, List } from 'lucide-react';
import { cn } from '../../lib/utils';
import { POS_SORTS } from './posProductSort';
import type { PosGridPrefs } from './posGridPrefs';

const seg = (on: boolean) => cn(
  'h-9 rounded-lg px-2.5 text-sm font-black transition-colors cursor-pointer inline-flex items-center justify-center gap-1',
  on ? 'bg-brand text-white' : 'text-content-muted hover:bg-surface-muted',
);

/**
 * Beside the POS categories (seen-pos-product-grid-task.md, phase 2):
 * «الترتيب» (a small menu), «صغير / عادي» in the grid, and grid / list.
 * Each change is the employee's own and is kept (posGridPrefs).
 */
export default function PosGridToolbar({ prefs, onChange }: { prefs: PosGridPrefs; onChange: (change: Partial<PosGridPrefs>) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2 self-end main-640:self-center">
      <div ref={boxRef} className="relative">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
          aria-label={`${t('pos.sort.label')}: ${t(`pos.sort.${prefs.sort}`)}`}
          className="h-[46px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand/50 cursor-pointer">
          <ArrowUpDown size={16} className="text-content-muted" aria-hidden="true" />
          {/* On a phone the icon says «الترتيب»: the three groups then fit one line. */}
          <span><span className="hidden main-640:inline">{t('pos.sort.label')}: </span>{t(`pos.sort.${prefs.sort}`)}</span>
        </button>
        {open && (
          <div role="menu" aria-label={t('pos.sort.label')} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
            className="absolute top-full end-0 z-30 mt-1 min-w-48 rounded-xl border border-border bg-surface p-1 shadow-lg">
            {POS_SORTS.map((s) => (
              <button key={s} type="button" role="menuitemradio" aria-checked={prefs.sort === s}
                onClick={() => { onChange({ sort: s }); setOpen(false); }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm font-bold text-content hover:bg-surface-muted cursor-pointer">
                <span>{t(`pos.sort.${s}`)}</span>
                {prefs.sort === s && <Check size={16} className="text-brand" aria-hidden="true" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {prefs.view === 'grid' && (
        <div role="group" aria-label={t('pos.tile_size.label')} className="flex items-center rounded-xl border border-border bg-surface p-1">
          <button type="button" aria-pressed={prefs.size === 'small'} onClick={() => onChange({ size: 'small' })} className={seg(prefs.size === 'small')}>{t('pos.tile_size.small')}</button>
          <button type="button" aria-pressed={prefs.size === 'normal'} onClick={() => onChange({ size: 'normal' })} className={seg(prefs.size === 'normal')}>{t('pos.tile_size.normal')}</button>
        </div>
      )}

      <div className="flex items-center rounded-xl border border-border bg-surface p-1">
        <button type="button" aria-label={t('pos.grid_view')} title={t('pos.grid_view')} aria-pressed={prefs.view === 'grid'} onClick={() => onChange({ view: 'grid' })} className={seg(prefs.view === 'grid')}>
          <LayoutGrid size={16} />
        </button>
        <button type="button" aria-label={t('pos.list_view')} title={t('pos.list_view')} aria-pressed={prefs.view === 'list'} onClick={() => onChange({ view: 'list' })} className={seg(prefs.view === 'list')}>
          <List size={16} />
        </button>
      </div>
    </div>
  );
}
