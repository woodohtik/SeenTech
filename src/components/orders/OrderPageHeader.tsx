/**
 * seen-order-page-look-saudi-names-task.md, phase 1: «إنشاء طلب جديد» looks
 * like the app's other pages -- the PageHeader of الطلبات and المخزون (an h2,
 * a line under it, a way back at the end), its parts white cards on the
 * page's background, and the save bar the content's width. No window title
 * strip, no ×.
 */
import React, { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../ui/PageHeader';
import { scrollToPageTop } from '../ui/keepFocusAboveBar';

/** A part of the page: a white card, like the other pages' (the customer, the items, the notes). */
export const ORDER_CARD = 'bg-surface rounded-2xl border border-border shadow-sm p-4 main-640:p-6';

/** The save bar: the content's width, edge to edge (over <main>'s side padding), on the screen's bottom. */
export const ORDER_SAVE_BAR = 'sticky bottom-0 z-10 mt-6 -mx-4 main-640:-mx-8 px-4 main-640:px-8 py-4 bg-surface border-t border-border shadow-[0_-8px_24px_rgba(14,42,66,0.06)] flex flex-wrap items-center justify-between gap-4';

/**
 * The pages that are the window's height (seen-quick-start-and-no-scroll-order-task.md, phases 3 and 4):
 * a part's card without padding of its own, the space between the parts (less on a short or a narrow
 * window), and the bar at the bottom -- part of the page, edge to edge over <main>'s side padding.
 */
export const ORDER_FIT_CARD = 'bg-surface rounded-2xl border border-border shadow-sm';
export const FIT_GAP = 'gap-2 min-[900px]:gap-3 [@media(max-height:680px)]:gap-2 [@media(max-width:899px)_and_(max-height:700px)]:gap-1.5';
export const ORDER_FIT_BAR = 'shrink-0 -mx-4 main-640:-mx-8 px-4 main-640:px-8 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] bg-surface border-t border-border shadow-[0_-8px_24px_rgba(14,42,66,0.06)] flex items-center gap-2 main-640:gap-3';

/**
 * Under 900px the order is tabs: two, or four where the activity has measurements or preferences
 * (seen-order-measure-inline-task.md, phase 3), in this order. «تأكيد» with a field missing stays on the open tab when the
 * field is there, and opens the first that has one when it is not.
 */
export type OrderTab = 'pieces' | 'measures' | 'prefs' | 'pay';
export function orderTabWithError(now: OrderTab, has: Partial<Record<OrderTab, boolean>>): OrderTab {
  if (has[now]) return now;
  return (Object.keys(has) as OrderTab[]).find((key) => has[key]) ?? now;
}

export function orderBackLabelKey(from: string | null): string {
  return from === 'pos' ? 'orders.back_to_pos' : from === 'customers' ? 'orders.back_to_customers' : from === 'home' ? 'orders.back_to_home' : from === 'start' ? 'orders.back_to_start' : 'orders.back_to_orders';
}

/**
 * A step of the new order as a page (seen-order-flow-customer-first-task.md):
 * the app's page header with the way back at its end. Opened from a scrolled
 * list or from another step, it starts at its top, its header seen.
 */
export function OrderStepHeader({ title, subtitle, backLabel, onBack }: { title: string; subtitle?: string; backLabel: string; onBack: () => void }) {
  const { i18n } = useTranslation();
  const Back = i18n.language === 'en' ? ArrowLeft : ArrowRight;
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => scrollToPageTop(back.current), []);
  return (
    <PageHeader title={title} subtitle={subtitle}>
      <button
        ref={back}
        type="button"
        onClick={onBack}
        className="min-h-11 px-4 main-640:px-6 py-2.5 rounded-2xl border border-border bg-surface text-content font-bold flex items-center gap-2 hover:bg-surface-muted transition-all"
      >
        <Back size={18} aria-hidden="true" />
        <span>{backLabel}</span>
      </button>
    </PageHeader>
  );
}

/**
 * The top line of a page that is the window's height (seen-quick-start-and-no-scroll-order-task.md,
 * phases 3 and 4): the way back first, then the page's name -- one line, so the page under it keeps
 * its height. Under 900px the way back is its arrow alone (named for a screen reader). `sub`: who or
 * what the page is about, beside the name where there is room. `children`: what sits at the line's end.
 */
export function OrderFitHeader({ title, sub, backLabel, onBack, stack, fields, children }: {
  title: string; sub?: string; backLabel: string; onBack: () => void;
  /** The line under the title instead of beside it (the customer's page: their name under «إضافة عميل جديد» on a phone). */
  stack?: boolean;
  /** The page's first fields on this line (the new order: customer, delivery, tailor); under 1200px they take the title's room and the way back is its arrow. */
  fields?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { i18n } = useTranslation();
  const Back = i18n.language === 'en' ? ArrowLeft : ArrowRight;
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => scrollToPageTop(back.current), []);
  return (
    <header data-order-top className="flex min-h-12 shrink-0 items-center gap-2 main-640:gap-3">
      <button ref={back} type="button" onClick={onBack} aria-label={backLabel}
        className={`flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-bold text-content hover:border-brand ${fields ? 'max-[1199px]:w-12 max-[1199px]:px-0' : 'max-[899px]:w-12 max-[899px]:px-0'}`}>
        <Back size={18} aria-hidden="true" />
        <span className={fields ? 'max-[1199px]:hidden' : 'max-[899px]:hidden'}>{backLabel}</span>
      </button>
      {fields ? (
        <>
          <h2 className="m-0 shrink-0 text-xl font-black text-content max-[1199px]:sr-only">{title}</h2>
          {fields}
        </>
      ) : stack ? (
        <div className="min-w-0 flex-1 leading-tight">
          <h2 className="m-0 truncate text-xl font-black text-content max-[899px]:text-lg">{title}</h2>
          {sub && <p className="m-0 truncate text-sm font-bold text-content-muted" data-order-top-sub="">{sub}</p>}
        </div>
      ) : (
        <>
          <h2 className={sub ? 'm-0 min-w-0 truncate text-xl font-black text-content max-[899px]:flex-1' : 'm-0 min-w-0 flex-1 truncate text-xl font-black text-content'}>{title}</h2>
          {sub && <p className="m-0 min-w-0 flex-1 truncate text-base font-medium text-content-muted max-[899px]:hidden" data-order-top-sub="">{sub}</p>}
        </>
      )}
      {children}
    </header>
  );
}

/** The new order's top line: «طلب جديد», and under 900px the notes and photos icons at its end (children). */
export function OrderPageHeader({ saved, backLabel, onBack, fields, children }: { saved: boolean; backLabel: string; onBack: () => void; fields?: React.ReactNode; children?: React.ReactNode }) {
  const { t } = useTranslation();
  return <OrderFitHeader title={saved ? t('orders.receipt_saved') : t('orders.new_order_title')} backLabel={backLabel} onBack={onBack} fields={fields}>{children}</OrderFitHeader>;
}
