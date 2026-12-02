import { CheckCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { supplierAccountStatus } from '../../utils/supplierAccount';

// The supplier account's status from its balance. A supplier who owes the
// shop reads "credit in the shop's favour", not "settled in full"
// (seen-live-audit-round3-2026-12-03-task.md M4).
const STYLE = {
  shop_credit: 'bg-brand/10 text-brand border-brand/20',
  settled: 'bg-[var(--seen-success-bg)] text-success border-success/20',
  high_due: 'bg-[var(--seen-danger-bg)] text-danger border-danger/20',
  due: 'bg-[var(--seen-warning-bg)] text-warning border-warning/20',
} as const;

export function SupplierStatusBadge({ balance, compact = false }: { balance: number; compact?: boolean }) {
  const { t } = useTranslation();
  const status = supplierAccountStatus(balance);
  const label = {
    shop_credit: t('procurement.status_shop_credit', 'رصيد لصالح المحل'),
    settled: t('procurement.status_paid_full', 'مخلص بالكامل'),
    high_due: t('procurement.status_high_due', 'ذمة معلقة مرتفعة'),
    due: t('procurement.status_partially_paid', 'مستحق للمورد'),
  }[status];
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full text-sm font-black border', compact ? 'px-2 py-0.5' : 'px-2.5 py-1', STYLE[status])}>
      {status === 'settled' && !compact && <CheckCircle size={12} />}
      <span>{label}</span>
    </span>
  );
}
