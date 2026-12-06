import React from 'react';
import { useTranslation } from 'react-i18next';
import { AttentionCard } from './cards/AttentionCard';
import { useOwnerAttention } from './attentionReadings';

/** The owner's «يحتاج انتباهك» for today, on the shop's «الرئيسية» (phase 6a). */
export function OwnerAttention({ tenantId, branchId }: { tenantId: string | undefined; branchId: string }) {
  const { t } = useTranslation();
  const q = useOwnerAttention(tenantId, branchId === 'all' ? null : branchId);
  if (q.isError) return <p className="text-sm font-bold text-danger" role="alert">{t('home.attention.load_failed')}</p>;
  if (!q.data) return null;
  return <AttentionCard items={q.data} />;
}
