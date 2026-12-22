import React from 'react';
import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSetupState } from '../../hooks/useSetupState';

/**
 * On the subscription page, before paying, while the shop's setup is unfinished
 * (seen-trial-skip-setup-task.md, question 7): after subscribing, the setup is required.
 */
export default function SetupBeforePayNote() {
  const { t } = useTranslation();
  const { setupPending } = useSetupState();
  if (!setupPending) return null;
  return (
    <p className="flex items-start gap-2 rounded-xl bg-[var(--seen-warning-bg)] text-warning px-3 py-2 text-sm font-bold" data-testid="setup-before-pay">
      <Info size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
      <span>{t('setup_pending.before_pay')}</span>
    </p>
  );
}
