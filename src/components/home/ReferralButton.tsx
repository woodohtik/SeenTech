import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Gift } from 'lucide-react';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { cn } from '../../lib/utils';

/**
 * «برنامج الإحالة» from the head of «الرئيسية» (seen-home-order-login-polish-task.md,
 * phase 1, decision 2): a gift button beside the notifications' bell, in its
 * shape and size, for whoever saw the tab in the menu (settings.view: the
 * owner and the manager). It opens the same page, /referral. `className` is its place in its line: on a phone
 * the owner's head spreads its parts, and the gift stays against the bell.
 */
export function ReferralButton({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff ?? null);
  if (!hasPermission('settings.view')) return null;
  const name = t('referral.title');
  return (
    <Link to="/referral" data-referral-button="" aria-label={name} title={name}
      className={cn('inline-grid min-h-11 min-w-11 pointer-coarse:min-h-12 pointer-coarse:min-w-12 shrink-0 place-items-center rounded-xl border border-border bg-surface p-2 shadow-sm transition-colors hover:bg-surface-muted main-640:rounded-2xl main-640:p-3', className)}>
      <Gift size={18} aria-hidden="true" className="text-brand main-640:size-6" />
    </Link>
  );
}

export default ReferralButton;
