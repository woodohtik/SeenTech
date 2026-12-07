import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Ruler } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface LineMeasureState {
  key: string;
  tone: 'ok' | 'warn' | 'muted';
  count?: number;
}

/**
 * What a piece says beside its button (seen-order-flow-customer-first-task.md,
 * phase 3): «المقاسات ما تعبّت» until the customer has measurements and every
 * one the shop requires, then «المقاسات مكتملة» with how many preferences the
 * piece has. Where no measurements are taken, the preferences alone.
 */
export function lineMeasureState(a: { takesMeasurements: boolean; hasAny: boolean; missing: number; prefs: number }): LineMeasureState {
  if (!a.takesMeasurements) return a.prefs > 0 ? { key: 'orders.line_measure.prefs', tone: 'ok', count: a.prefs } : { key: 'orders.line_measure.no_prefs', tone: 'muted' };
  if (!a.hasAny || a.missing > 0) return { key: 'orders.line_measure.empty', tone: 'warn' };
  return a.prefs > 0 ? { key: 'orders.line_measure.complete_prefs', tone: 'ok', count: a.prefs } : { key: 'orders.line_measure.complete', tone: 'ok' };
}

/** The state's short wording, read under the button's own name («مكتملة · 4 تفضيلات», «ما تعبّت»). */
function shortKey(key: string): string {
  return /\.(empty|complete|complete_prefs)$/.test(key) ? key.replace('line_measure.', 'line_measure.short_') : key;
}

/**
 * A piece's way to its own page: the measurements and its tailoring preferences.
 * One button of the piece's row (seen-quick-start-and-no-scroll-order-task.md,
 * phase 3): its name, and under it what the piece still needs.
 */
export function OrderLineMeasureButton({ index, state, onOpen, forward = 'left' }: {
  index: number;
  state: LineMeasureState;
  onOpen: () => void;
  /** Which way the page reads on: left in Arabic and Urdu, right in English. */
  forward?: 'left' | 'right';
}) {
  const { t } = useTranslation();
  const Next = forward === 'left' ? ChevronLeft : ChevronRight;
  const Mark = state.tone === 'ok' ? CheckCircle2 : state.tone === 'warn' ? AlertCircle : Ruler;
  const id = `order-item-${index}-measure`;
  return (
    <button type="button" id={id} onClick={onOpen} aria-describedby={`${id}-state`} data-tone={state.tone}
      className={cn('flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border bg-surface px-2.5 text-start hover:border-brand',
        state.tone === 'warn' ? 'border-warning/50' : 'border-brand/30')}>
      <Mark size={18} aria-hidden="true" className={cn('shrink-0', state.tone === 'ok' ? 'text-success' : state.tone === 'warn' ? 'text-warning' : 'text-brand')} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-bold text-content">{t('orders.line_measure.button')}</span>
        <span id={`${id}-state`} className={cn('block truncate text-sm font-medium',
          state.tone === 'ok' ? 'text-success' : state.tone === 'warn' ? 'text-warning' : 'text-content-muted')}>
          {t(shortKey(state.key), state.count !== undefined ? { count: state.count } : undefined)}
        </span>
      </span>
      <Next size={16} aria-hidden="true" className="order-row-next shrink-0 text-content-muted" />
    </button>
  );
}

export default OrderLineMeasureButton;
