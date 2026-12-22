import React, { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { measurementSetFor } from '../../constants/measurementFields';
import { useToast } from '../../contexts/ToastContext';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { FIRST_ORDER_STEPS, currentStep, isOptional, stepNumber } from './firstOrderSteps';
import { GUIDE_EVENT, clearGuideSaved, openGuideTab, readGuideState, useGuideSnapshot, writeGuideState, type GuideState } from './guideState';
import { useFirstOrderPending } from './useFirstOrderPending';
import GuideFrame from './GuideFrame';

/** Who it starts for by itself: the one who signed the shop up, or a manager (question 1). */
const LEADS = new Set(['owner', 'manager']);

/**
 * «دليل أول طلب» (seen-first-order-guide-task.md): walks the shop's owner from «طلب جديد» on «الوصول السريع»
 * through the order's fields to «حفظ الطلب», each step passed when it is really done (firstOrderSteps). Only on
 * /start and /orders/new, only while the shop has made no order (or started again from the help menu). Its own
 * component: the old tour (OnboardingTour) is untouched and stays held until the first order.
 */
export default function FirstOrderGuide({ tenantId, staffId, role }: { tenantId: string; staffId: string; role: string | undefined }) {
  const { t } = useTranslation();
  const { info } = useToast();
  const { pathname } = useLocation();
  const { capabilities, isLegacyVertical } = useVerticalConfig();
  const wide = useMediaQuery('(min-width: 900px)');
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const page = pathname === '/start' ? 'start' : pathname === '/orders/new' ? 'order' : null;

  const [state, setState] = useState<GuideState | null>(() => readGuideState(tenantId, staffId));
  useEffect(() => {
    const read = () => setState(readGuideState(tenantId, staffId));
    read();
    window.addEventListener(GUIDE_EVENT, read);
    return () => window.removeEventListener(GUIDE_EVENT, read);
  }, [tenantId, staffId]);
  const save = useCallback((next: GuideState) => { writeGuideState(tenantId, staffId, next); setState(next); }, [tenantId, staffId]);

  const open = !state || state.status === 'running';
  const forced = !!state?.forced;
  const allowed = forced || LEADS.has(role ?? '');
  const pending = useFirstOrderPending(tenantId, !!page && open && allowed && !forced);
  const active = !!page && open && allowed && (forced || pending === 'yes');
  const reached = state?.step ?? 0;

  // A shop that already has an order: remembered, not asked again.
  useEffect(() => {
    if (pending === 'no' && open && !forced) save({ step: reached, status: 'done' });
  }, [pending, open, forced, reached, save]);
  useEffect(() => { if (active && !state) save({ step: 0, status: 'running' }); }, [active, state, save]);

  // Saved: the guide is done; «مبروك! أول طلب في سين» is the celebrations' own (question 10).
  const { form, saved } = useGuideSnapshot();
  useEffect(() => {
    if (!saved) return;
    clearGuideSaved();
    if (open) save({ step: reached, status: 'done' });
  }, [saved, open, reached, save]);

  const index = !active ? -1 : page === 'start' ? 0 : form ? currentStep(form, reached) : -1;
  const step = index >= 0 ? FIRST_ORDER_STEPS[index] : null;
  useEffect(() => { if (active && index > reached) save({ step: index, status: 'running', forced: forced || undefined }); }, [active, index, reached, forced, save]);
  // A phone's order is tabs: the step's own is opened (question 6).
  useEffect(() => { if (page === 'order' && !wide && step?.tab) openGuideTab(step.tab); }, [page, wide, step?.tab, index]);
  // Help clips stay away while it runs (isTourRunning).
  const running = !!step;
  useEffect(() => {
    if (!running) return;
    document.body.setAttribute('data-guide-running', '');
    return () => document.body.removeAttribute('data-guide-running');
  }, [running]);

  if (!step) return null;
  const measures = page === 'order' && form ? form.measures : measurementSetFor(capabilities.body_measurements).length > 0;
  const { n, total } = stepNumber(step.key, measures);
  const optional = !!form && page === 'order' && isOptional(step.key, form);
  const skip = () => {
    save({ step: reached, status: 'skipped' });
    info(t('guide.first_order.skipped'));
  };
  const next = () => save({ step: index + 1, status: 'running', forced: forced || undefined });

  return (
    <GuideFrame target={step.target} stepKey={step.key} reduced={reduced}>
      <section key={step.key} aria-label={t('guide.first_order.label')} aria-live="polite" data-first-order-guide={step.key}
        className={cn('rounded-2xl border border-border bg-surface p-4 shadow-[0_12px_32px_rgba(14,42,66,0.22)]', !reduced && 'seen-enter-rise')}>
        <div className="flex items-center gap-2">
          <span className="text-sm font-extrabold text-brand">{t('guide.first_order.step_of', { n, total })}</span>
          <span aria-hidden="true" className="ms-auto flex gap-1">
            {Array.from({ length: total }, (_, i) => <span key={i} className={cn('h-1.5 w-3 rounded-full', i < n ? 'bg-brand' : 'bg-border')} />)}
          </span>
        </div>
        <h2 className="m-0 mt-1.5 text-base font-black text-content">{t(`guide.first_order.steps.${step.key}.title`)}</h2>
        <p className="m-0 mt-1 text-sm leading-relaxed text-content-muted">
          {t(`guide.first_order.steps.${step.key}.line`, { external: t(isLegacyVertical ? 'orders.external_fabric' : 'orders.customer_fabric') })}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <button type="button" onClick={skip} className="min-h-11 rounded-xl px-2 text-sm font-bold text-content-muted hover:text-content">
            {t('guide.first_order.skip')}
          </button>
          {optional && (
            <button type="button" onClick={next} className="ms-auto min-h-11 rounded-xl bg-brand px-5 text-sm font-bold text-white hover:bg-brand/90">
              {t('guide.first_order.next')}
            </button>
          )}
        </div>
      </section>
    </GuideFrame>
  );
}
