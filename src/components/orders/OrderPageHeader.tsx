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

export function OrderPageHeader({ saved, backLabel, onBack }: { saved: boolean; backLabel: string; onBack: () => void }) {
  const { t } = useTranslation();
  return <OrderStepHeader title={saved ? t('orders.receipt_saved') : t('orders.create_new_order')} subtitle={t('orders.new_order_subtitle')} backLabel={backLabel} onBack={onBack} />;
}
