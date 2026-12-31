import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BUSINESS_INFO } from '../../constants/businessInfo';
import { SUPPORT_EMAIL } from '../../constants/support';
import { useToast } from '../../contexts/ToastContext';
import { normalizeLang } from '../../lib/direction';
import { cn } from '../../lib/utils';
import { exportTenantData } from '../../services/tenantExportService';
import { openWhatsApp } from '../../utils/whatsapp';
import type { BillingTenant } from './subscriptionState';

const LINK = 'inline-flex min-h-12 cursor-pointer items-center font-semibold text-brand hover:underline disabled:opacity-60';

/** The end of the page: support and the refund policy, and (the owner only, PLATFORM-08) the shop's own data. */
export default function BillingFooter({ tenantId, tenant, isOwner }: { tenantId: string; tenant: BillingTenant; isOwner: boolean }) {
  const { t, i18n } = useTranslation();
  const { error: toastError } = useToast();
  const [exporting, setExporting] = useState(false);
  const lang = normalizeLang(i18n.language);
  const exportData = async () => {
    setExporting(true);
    try { await exportTenantData(tenantId, tenant.name ?? undefined); } catch (err) { toastError(err); } finally { setExporting(false); }
  };
  return (
    <div className="grid gap-7 border-t border-border pt-6 md:grid-cols-2">
      <section aria-labelledby="billing-help" className="flex flex-col gap-1">
        <h3 id="billing-help" className="m-0 font-sans text-lg font-semibold text-content">{t('billing.help.title')}</h3>
        <p className="m-0 text-base text-content-muted">{t('billing.help.text')}</p>
        <div className="flex flex-wrap gap-x-6">
          <button type="button" className={LINK} onClick={() => { openWhatsApp({ phone: BUSINESS_INFO.supportPhone, message: '', kind: 'internal' }); }}>{t('subscription.lock_contact_support')}</button>
          <a className={LINK} href={lang === 'ar' ? '/refund' : `/refund?lang=${lang}`} target="_blank" rel="noopener noreferrer">{t('billing.help.refund')}</a>
        </div>
      </section>
      {isOwner && (
        <section aria-labelledby="billing-data" className="flex flex-col gap-1">
          <h3 id="billing-data" className="m-0 font-sans text-lg font-semibold text-content">{t('billing.data.title')}</h3>
          <p className="m-0 text-base text-content-muted">{t('billing.data.desc')}</p>
          <div className="flex flex-wrap gap-x-6">
            <button type="button" className={LINK} disabled={exporting} onClick={() => void exportData()}>{exporting ? t('billing.data.exporting') : t('billing.data.export')}</button>
            <a className={cn(LINK, 'text-danger')} href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('billing.data.delete_subject'))}&body=${encodeURIComponent(`${tenant.name || ''} (${tenantId})`)}`}>{t('billing.data.request_delete')}</a>
          </div>
        </section>
      )}
    </div>
  );
}
