import React, { createContext, useContext, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { metersToYards } from '../../../utils/fabricEstimate';
import { useElementSize } from '../../../lib/useElementSize';
import { useNotesFit } from './useNotesFit';
import { PriceDisplay } from '../../PriceDisplay';
import { FIT_GAP, ORDER_FIT_BAR, ORDER_FIT_CARD, type OrderTab } from '../OrderPageHeader';

/**
 * seen-order-notes-photos-visible-task.md: the page's own height (under the first line) from which the notes have a
 * line each with its title -- a window of 800px on a computer, 700px on a phone (measured on the page: the first
 * line, the tabs and the bar take 95px and 246px). Lower, they share one line.
 */
export const NOTES_ROOM = { wide: 705, narrow: 454 } as const;

/** What the page tells its parts: a short page, and the estimated fabric that then moves into the piece's card. */
/** Whether the page is short (the notes in one line): what is round them gives them the room. */
export const OrderFit = createContext<{ compact: boolean; meters?: number | null }>({ compact: false });
export const useOrderFit = () => useContext(OrderFit);

/**
 * The new order's page where the activity has measurements or preferences (seen-order-measure-inline-task.md): the
 * order, the customer's measurements and the pieces' preferences in one page the window's height, saved by one
 * button. Its parts are given; this is where they go.
 *
 *  - From 900px: the measurements and the preferences, and beside them a 20rem column -- the chosen piece's card,
 *    the payment, the notes and the photos, a line of words and «حفظ الطلب».
 *  - Under 900px: tabs -- the pieces, the measurements, the preferences, the payment (with the notes and the
 *    photos under it) -- and the bar with the total and «حفظ الطلب». A tab with something missing has a red mark.
 */
export function OrderInlinePage({ wide, tabs, tab, onTab, area, pieces, card, when, money, notes, meters, extras, note, formId, saving, saveLabel, total, count }: {
  wide: boolean;
  /** Under 900px: the page's tabs, in order. */
  tabs: ReadonlyArray<{ key: OrderTab; name: string; bad?: boolean }>;
  tab: OrderTab;
  onTab: (tab: OrderTab) => void;
  /** OrderMeasureArea. */
  area: React.ReactNode;
  /** Under 900px, over the card: the pieces' buttons with «+ تفصيل جديد» and what else the page adds there. */
  pieces: React.ReactNode;
  /** The chosen piece's card. */
  card: React.ReactNode;
  /** Under 900px, over the payment: the delivery and the tailor (from 900px they are on the first line). */
  when: React.ReactNode;
  money: React.ReactNode;
  /** Under the payment: the notes and the photos (OrderNotesPanel), one line each or both in one (`compact`). */
  notes: (compact: boolean) => React.ReactNode;
  /** The chosen piece's estimated fabric (OrderInlineNote's): in the card when the page is short. */
  meters?: number | null;
  /** Under 900px, under the piece's card: what else the page adds there (a women's shop's occasion). */
  extras: React.ReactNode;
  /** The line over «حفظ الطلب»: what is missing, or the fabric's estimate. */
  note: React.ReactNode;
  /** The order's <form>: the button is not inside it, so Enter in a field saves nothing. */
  formId: string;
  saving: boolean;
  saveLabel: string;
  total: number;
  count: number;
}) {
  const { t } = useTranslation();
  // The page's height decides, not the window's: a line over the page (a trial's banner) takes from it too.
  const gridRef = useRef<HTMLDivElement>(null);
  const room = useElementSize(gridRef, undefined, true);
  const compact = room.h > 0 && room.h < (wide ? NOTES_ROOM.wide : NOTES_ROOM.narrow);
  // A tall page whose column has no room for the notes' titles (the whole order): the notes alone take one line.
  const sideRef = useRef<HTMLDivElement>(null);
  const crowded = useNotesFit(sideRef, compact);
  // A short page: «حفظ الطلب» and the tabs are 44px, not 48 (golden 23, a phone's «الدفع» with «نقدي + شبكة»).
  const save = (className: string) => (
    <button type="submit" form={formId} disabled={saving} data-order-save=""
      className={cn(compact ? 'min-h-11' : 'min-h-12', 'shrink-0 rounded-xl bg-brand px-6 text-base font-bold text-white shadow-lg shadow-brand/20 hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50', className)}>
      {saveLabel}
    </button>
  );
  return (
    <OrderFit.Provider value={{ compact, meters }}>
      {!wide && (
        <div role="group" aria-label={t('orders.fit.tabs_label')} data-order-tabs="" className="flex shrink-0 overflow-hidden rounded-2xl border border-border bg-surface">
          {tabs.map(({ key, name, bad }) => (
            <button key={key} type="button" data-tab={key} data-tab-bad={bad ? '' : undefined} aria-pressed={tab === key} onClick={() => onTab(key)}
              className={cn('relative min-w-0 flex-auto truncate', compact ? 'h-11' : 'h-12', ' rounded-none! px-1.5 text-sm font-bold', tab === key ? 'bg-brand text-white' : 'text-content-muted hover:text-content')}>
              {name}
              {bad && <><span aria-hidden="true" className="absolute end-1 top-1.5 size-2 rounded-full bg-danger ring-1 ring-surface" /><span className="sr-only">{t('orders.fit.piece_bad')}</span></>}
            </button>
          ))}
        </div>
      )}

      <div ref={gridRef} className={cn('grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]', FIT_GAP, wide && 'grid-cols-[minmax(0,1fr)_20rem] pb-2 [@media(min-height:700px)]:pb-4')}>
        {!wide && (
          <section aria-label={t('orders.required_items')} data-order-pieces="" data-layout-column="" hidden={tab !== 'pieces'} className={cn('flex min-h-0 min-w-0 flex-col overflow-y-auto', FIT_GAP)}>
            {pieces}
            {card}
            {extras}
          </section>
        )}
        {area}
        <div data-layout-column="" hidden={!wide && tab !== 'pay'} className="flex min-h-0 min-w-0 flex-col gap-2">
          {/* A window lower than the page was drawn for (under 650px) scrolls here, and the save stays where it is. */}
          <div ref={sideRef} data-order-side="" className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto', compact ? 'gap-1.5 max-[899px]:gap-0.5' : 'gap-2 max-[899px]:gap-1.5')}>
            {wide ? card : <div className="flex shrink-0 items-center gap-2 *:min-w-0" data-order-when="">{when}</div>}
            {money}
            {notes(compact || crowded)}
          </div>
          {wide ? (
            // A short page: the line over the save goes beside it (golden 23 at 1366x657 needed its 26px).
            <div data-order-actions={compact ? 'row' : ''} className={cn('flex shrink-0', compact ? 'flex-row items-center gap-2' : 'flex-col gap-1.5')}>
              {compact ? <div data-order-note="" className="min-w-0 flex-1 empty:hidden">{note}</div> : note}
              {save(compact ? 'flex-1' : 'w-full')}
            </div>
          ) : null}
        </div>
      </div>

      {!wide && (
        <div data-order-actions="" className={ORDER_FIT_BAR}>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="m-0 text-lg font-black text-content" data-order-bar-total=""><PriceDisplay amount={total} /></p>
            {note ?? <p className="m-0 truncate text-sm font-medium text-content-muted">{t('orders.fit.count', { count })}</p>}
          </div>
          {save('px-8')}
        </div>
      )}
    </OrderFit.Provider>
  );
}

/** The line over the save: something missing, else the fabric the customer's measurements need, else whose preferences were filled in. */
export function OrderInlineNote({ missing, notice, meters, filled }: {
  missing: boolean;
  /** «ما فيه وردية مفتوحة»: here from 900px, the card over it has no room for one more line. */
  notice?: React.ReactNode;
  /** null: cannot be worked out yet. undefined: this activity has no estimate. */
  meters?: number | null;
  filled?: string;
}) {
  const { t } = useTranslation();
  const { compact } = useOrderFit();
  if (missing) {
    return (
      <p role="alert" className="m-0 flex items-center gap-1 truncate text-sm font-bold text-danger">
        <AlertCircle size={14} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{t('orders.fill_required_fields')}</span>
      </p>
    );
  }
  if (notice) return <>{notice}</>;
  // Nothing to say (on a short page the fabric is in the card): nothing drawn, so no room taken.
  if (!filled && (meters === undefined || compact)) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm leading-5">
      {meters !== undefined && !compact && (
        <p role="status" data-measure-fabric="" className="m-0 shrink-0 font-bold text-content-muted"
          title={meters === null ? t('measurements.fabric_estimate_missing') : t('measurements.fabric_estimate_line', { meters: meters.toFixed(2), yards: metersToYards(meters).toFixed(2) })}>
          {meters === null ? t('orders.fit.fabric_est_none') : t('orders.fit.fabric_short', { meters: meters.toFixed(2) })}
        </p>
      )}
      {filled && <p role="status" title={filled} className="m-0 min-w-0 truncate font-bold text-brand">{filled}</p>}
    </div>
  );
}

/** A field on the page's first line: a 48px box with its name inside it (the delivery, the tailor). */
export function TopLineField({ label, title, named, bad, date, children, className }: { label: string; title?: string; /** «دليل أول طلب» points at the delivery date here. */ date?: boolean; /** Its name shows on a phone too (a value that does not say what it is). */ named?: boolean; bad?: boolean; children: React.ReactNode; className?: string }) {
  // In a phone's short «الدفع» (inside the page) 44px; the page's first line is outside it and keeps 48.
  const { compact } = useOrderFit();
  return (
    <div aria-invalid={bad || undefined} title={title} data-order-date={date ? '' : undefined}
      className={cn(ORDER_FIT_CARD, 'flex min-w-0 items-center rounded-xl! shadow-none! focus-within:border-brand', compact ? 'h-11' : 'h-[48px]', bad && 'border-danger ring-2 ring-danger', className)}>
      <span className={cn('shrink-0 ps-3 text-sm font-semibold text-content-muted', named ? 'min-[900px]:max-[1199px]:sr-only' : 'max-[1199px]:sr-only')}>{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
