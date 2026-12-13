import React from 'react';
import { useTranslation } from 'react-i18next';
import { AttentionCard } from './cards/AttentionCard';
import { WeeklySummaryCard } from './cards/WeeklySummaryCard';
import { useOwnerAttention } from './attentionReadings';
import { useWeekly } from './weeklySummary';

/**
 * The owner's readings on the shop's «الرئيسية» (seen-reports-by-role-study.md,
 * phase 6): «يحتاج انتباهك اليوم» (6a, 6c) and «ملخص الأسبوع» (6b), for the
 * branch picked. Off «الرئيسية» (seen-role-readings-gaps-task.md, Q3).
 */
export function OwnerAttention({ tenantId, branchId }: { tenantId: string | undefined; branchId: string }) {
  const { t } = useTranslation();
  const branch = branchId === 'all' ? null : branchId;
  const today = useOwnerAttention(tenantId, branch);
  const week = useWeekly(tenantId, branch);
  if (today.isError || week.isError) return <p className="text-sm font-bold text-danger" role="alert">{t('home.attention.load_failed')}</p>;
  if (!today.data && !week.data) return null;
  return (
    <div className="grid grid-cols-1 main-900:grid-cols-2 gap-4 items-start">
      {today.data && <AttentionCard items={today.data} />}
      {week.data && <WeeklySummaryCard week={week.data} />}
    </div>
  );
}
