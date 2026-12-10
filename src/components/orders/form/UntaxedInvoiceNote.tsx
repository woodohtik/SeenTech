import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';

/**
 * seen-order-sheet-untaxed-invoice-task.md, phase 4 (ق2): under the card after a save, for the manager (owner or
 * admin) only, in a shop that has not turned tax on: why its invoice has no tax, and where to turn it on.
 */
export default function UntaxedInvoiceNote() {
  const { t } = useTranslation();
  return (
    <p data-untaxed-note className="flex items-start gap-2 rounded-[14px] border border-border bg-surface px-4 py-3 text-sm leading-relaxed text-content-muted">
      <Info size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-brand" />
      <span>
        {t('orders.saved_screen.untaxed_note')}{' '}
        <Link to="/settings?tab=tax" className="font-bold text-brand underline underline-offset-2">{t('orders.saved_screen.untaxed_note_link')}</Link>
      </span>
    </p>
  );
}
