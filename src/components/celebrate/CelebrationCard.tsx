import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { VerticalIcon } from '../ui/VerticalIcon';
import { cn } from '../../lib/utils';
import type { MilestoneAction, MilestoneKey } from './milestones';

/** Goes by itself after this long, unless the pointer is on it (question 2). */
export const CELEBRATION_MS = 8000;

function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq?.addEventListener) return;
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

// A light handful of paper bits: where each starts, when, and its colour.
const CONFETTI = [
  { left: 8, delay: 0, color: 'var(--color-brand)' },
  { left: 18, delay: 120, color: 'var(--color-warning)' },
  { left: 30, delay: 60, color: 'var(--color-success)' },
  { left: 44, delay: 180, color: 'var(--color-brand)' },
  { left: 56, delay: 30, color: 'var(--color-danger)' },
  { left: 68, delay: 150, color: 'var(--color-warning)' },
  { left: 80, delay: 90, color: 'var(--color-success)' },
  { left: 92, delay: 210, color: 'var(--color-brand)' },
];

interface Props {
  milestone: MilestoneKey;
  action: MilestoneAction | null;
  onAct: (to: string) => void;
  onClose: () => void;
}

/**
 * «مبروك» (seen-first-time-celebrations-task.md, question 2; Figma «Celebration card»): top centre,
 * the page behind keeps working (no backdrop, not a dialog). Phone: the screen's width less its
 * margins, the buttons one under the other. Above the invoice window without closing it.
 */
export default function CelebrationCard({ milestone, action, onAct, onClose }: Props) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => closeRef.current(), CELEBRATION_MS);
    return () => window.clearTimeout(timer);
  }, [paused, milestone]);

  const titleId = `celebration-${milestone}-title`;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[400] flex justify-center px-4 sm:top-5">
      <section
        role="status"
        aria-live="polite"
        aria-labelledby={titleId}
        data-celebration={milestone}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        className={cn(
          'pointer-events-auto relative w-full max-w-md overflow-hidden rounded-2xl border border-brand/20 bg-surface p-4 shadow-xl',
          !reduced && 'seen-enter-rise',
        )}
      >
        {!reduced && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-full">
            {CONFETTI.map((c, i) => (
              <span
                key={i}
                data-confetti
                className="seen-confetti absolute top-0 h-2 w-1.5 rounded-sm"
                style={{ left: `${c.left}%`, background: c.color, animationDelay: `${c.delay}ms` }}
              />
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label={t('celebrate.close')}
          className="absolute top-2 end-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-content-muted hover:bg-surface-muted hover:text-content"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="relative flex items-start gap-3 pe-8">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
            <VerticalIcon kind="celebrate" size={22} />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-bold text-content">{t(`celebrate.${milestone}.title`)}</h2>
            <p className="mt-0.5 text-sm text-content-muted">{t(`celebrate.${milestone}.line`)}</p>
          </div>
        </div>
        <div className="relative mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
          {action && (
            <button
              type="button"
              onClick={() => onAct(action.to)}
              className="min-h-11 rounded-xl bg-brand px-4 text-sm font-bold text-white hover:bg-brand/90 sm:order-2"
            >
              {t(action.labelKey)}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold text-content hover:bg-surface-muted sm:order-1"
          >
            {t('celebrate.later')}
          </button>
        </div>
      </section>
    </div>
  );
}
