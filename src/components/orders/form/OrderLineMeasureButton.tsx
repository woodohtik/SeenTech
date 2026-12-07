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

/** A piece's way to its own page: the measurements and its tailoring preferences. */
export function OrderLineMeasureButton({ index, state, onOpen, forward = 'left' }: {
  index: number;
  state: LineMeasureState;
  onOpen: () => void;
  /** Which way the page reads on: left in Arabic and Urdu, right in English. */
  forward?: 'left' | 'right';
}) {
  const { t } = useTranslation();
  const Next = forward === 'left' ? ChevronLeft : ChevronRight;
  const Mark = state.tone === 'ok' ? CheckCircle2 : AlertCircle;
  const id = `order-item-${index}-measure`;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <button type="button" id={id} onClick={onOpen} aria-describedby={`${id}-state`}
        className="min-h-11 inline-flex items-center gap-2 rounded-xl border border-brand/30 bg-surface px-4 text-sm font-black text-brand hover:bg-brand hover:text-white">
        <Ruler size={18} aria-hidden="true" />
        {t('orders.line_measure.button')}
        <Next size={18} aria-hidden="true" />
      </button>
      <p id={`${id}-state`} className={cn('m-0 inline-flex items-center gap-1.5 text-sm font-bold',
        state.tone === 'ok' ? 'text-success' : state.tone === 'warn' ? 'text-warning' : 'text-content-muted')}>
        {state.tone !== 'muted' && <Mark size={16} aria-hidden="true" />}
        <span>{t(state.key, state.count !== undefined ? { count: state.count } : undefined)}</span>
      </p>
    </div>
  );
}

export default OrderLineMeasureButton;
