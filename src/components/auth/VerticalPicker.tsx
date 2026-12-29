import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { DEFAULT_VERTICAL, listVerticals } from '../../services/verticalService';
import type { Vertical } from '../../types/expansion';
import { offeredVerticals } from '../../lib/signupVerticals';

/** The activity the sign-up link names (`?vertical=`), else the default. */
export function initialVertical(search: string): string {
  const v = new URLSearchParams(search).get('vertical') || '';
  return /^[a-z_]{2,40}$/.test(v) ? v : DEFAULT_VERTICAL;
}

const isOpen = (v: Vertical) => !v.readiness || v.readiness === 'ready';

/**
 * «نشاط محلك» on the sign-up screen (Figma «الدخول والتسجيل»; seen-trial-skip-setup-task.md,
 * question 1): one pill per activity, wrapping; an activity not ready yet shows «قريباً» and
 * cannot be chosen. It decides the sections the shop sees; support changes it later.
 */
export function VerticalPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const { t, i18n } = useTranslation();
  const [verticals, setVerticals] = useState<Vertical[]>([]);

  useEffect(() => {
    let live = true;
    listVerticals()
      .then((list) => { if (live) setVerticals(offeredVerticals(list)); }) // furniture is not offered (seen-clothing-direction-task.md)
      .catch((err) => console.error('Failed to load verticals list:', err));
    return () => { live = false; };
  }, []);

  // A link naming an activity that is not open: back to the default (or the first open one).
  useEffect(() => {
    if (!verticals.length) return;
    const chosen = verticals.find((v) => v.key === value);
    if (chosen && isOpen(chosen)) return;
    const fallback = verticals.find((v) => v.key === DEFAULT_VERTICAL && isOpen(v)) || verticals.find(isOpen);
    if (fallback && fallback.key !== value) onChange(fallback.key);
  }, [verticals, value, onChange]);

  return (
    <div className="space-y-2">
      <span id="signup-vertical-label" className="block text-sm font-bold text-content">
        {t('signup_vertical.label')} <span className="text-danger" aria-hidden="true">*</span>
      </span>
      <div role="radiogroup" aria-labelledby="signup-vertical-label" className="flex flex-wrap gap-2">
        {verticals.map((v) => {
          const open = isOpen(v);
          const selected = v.key === value;
          return (
            <button
              key={v.key}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!open}
              onClick={() => open && onChange(v.key)}
              className={cn(
                'min-h-11 px-4 rounded-full border text-sm font-bold transition-colors inline-flex items-center gap-1.5',
                selected ? 'border-brand bg-brand/10 text-brand' : 'border-border bg-surface text-content hover:border-brand/40',
                !open && 'opacity-60 cursor-not-allowed hover:border-border',
              )}
            >
              {i18n.language === 'ar' ? v.name_ar : (v.name_en || v.name_ar)}
              {!open && <span className="text-sm font-bold text-content-muted">{t('onboarding.vertical_coming_soon', 'قريباً')}</span>}
            </button>
          );
        })}
      </div>
      <p className="text-sm text-content-muted">{t('signup_vertical.hint')}</p>
    </div>
  );
}
