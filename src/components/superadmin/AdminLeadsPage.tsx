import React from 'react';
import { useTranslation } from 'react-i18next';
import LeadsInbox from './LeadsInbox';

/**
 * «طلبات الزوار» (/admin/leads): the landing page's forms, on their own page
 * (seen-superadmin-audit-2026-12-10-task.md, phase 3 item 5). They used to sit
 * under «طلبات الاشتراك», which is shops paying for a plan -- another thing.
 */
export default function AdminLeadsPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-3xl font-black text-content">{t('saas.console.leads.title')}</h2>
        <p className="text-content-muted font-bold text-sm mt-1">{t('saas.console.leads.subtitle')}</p>
      </header>
      <LeadsInbox />
    </div>
  );
}
