import React from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SmartSelect } from '../ui/SmartSelect';
import type { Vertical } from '../../types/expansion';
import { offeredVerticals } from '../../lib/signupVerticals';

/**
 * The shop's activity in the setup's first step (moved from Onboarding.tsx).
 * seen-trial-skip-setup-task.md, phase 5: `locked` when sign-up already saved it (or the shop has
 * orders): shown, not chosen -- support changes it. Otherwise chosen as before, with the starter kit.
 */
export function OnboardingVerticalField<T extends FieldValues & { vertical: string }>({ control, value, verticals, locked, starterKit, onStarterKit }: {
  control: Control<T>;
  value: string;
  verticals: Vertical[];
  locked: boolean;
  starterKit: boolean;
  onStarterKit: (on: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const label = (v: Vertical) => (i18n.language === 'ar' ? v.name_ar : (v.name_en || v.name_ar));
  const current = verticals.find((v) => v.key === value);
  return (
    <div className="md:col-span-2 space-y-2">
      <label className="text-sm font-bold text-content flex items-center gap-2">
        {t('onboarding.fields.activity_type')}
      </label>
      {locked ? (
        <div data-testid="onboarding-vertical-locked" className="w-full bg-surface-muted border border-border rounded-xl min-h-12 px-3 py-2 text-sm sm:text-base">
          <span className="font-bold text-content block">{current ? label(current) : value}</span>
          <span className="text-content-muted text-sm">{t('signup_vertical.hint')}</span>
        </div>
      ) : (
        <div data-testid="onboarding-vertical-select">
          <Controller
            control={control}
            name={"vertical" as Path<T>}
            render={({ field }) => (
              <SmartSelect
                {...field}
                className="w-full bg-white border border-border focus-within:border-brand rounded-xl h-12 px-3 text-sm sm:text-base font-bold outline-none transition-all shadow-sm"
                // Only a ready vertical can be chosen (Phase 0 of seen-verticals-readiness-task.md;
                // the database refuses the others too). A list from an older database (no readiness)
                // stays as it was.
                options={offeredVerticals(verticals, value).map((v) => { // furniture only for a shop on it (seen-clothing-direction-task.md)
                  const open = !v.readiness || v.readiness === 'ready';
                  return {
                    value: v.key,
                    label: label(v),
                    disabled: !open,
                    badge: open ? undefined : t('onboarding.vertical_coming_soon', 'قريباً'),
                  };
                })}
              />
            )}
          />
          {value && value !== 'mens_tailoring' && (
            <label className="flex items-start gap-3 min-h-11 pt-2 cursor-pointer" data-testid="onboarding-starter-kit">
              <input type="checkbox" checked={starterKit} onChange={(e) => onStarterKit(e.target.checked)} className="w-5 h-5 mt-0.5 accent-brand shrink-0" />
              <span className="text-sm text-content">
                <span className="font-bold block">{t('onboarding.starter_kit')}</span>
                <span className="text-content-muted">{t('onboarding.starter_kit_hint')}</span>
              </span>
            </label>
          )}
        </div>
      )}
    </div>
  );
}
