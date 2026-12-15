import React from 'react';
import { useTranslation } from 'react-i18next';
import Timeline from '../Timeline';

/** «النشاط»: one timeline for everything that happened to the shop, read when the tab opens. */
export default function ActivityTab({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  return (
    <section className="bg-surface rounded-2xl border border-border p-5" data-activity>
      <h2 className="text-base font-black text-content mb-1">{t('saas.tenant_page.tabs.activity')}</h2>
      <p className="text-sm font-bold text-content-muted mb-3">{t('saas.tenant_page.timeline.note')}</p>
      <Timeline tenantId={tenantId} />
    </section>
  );
}
