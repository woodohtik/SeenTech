import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabase/client';
import { cn } from '../../../lib/utils';

/**
 * «التهيئة: ناقصة/مكتملة» on the super admin's shop page (seen-trial-skip-setup-task.md,
 * question 11), from the shop's setup request (tailor_requests.onboarding_step; the super admin
 * may read it). No request row, or not allowed to read it: nothing.
 */
export default function SetupStateBadge({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { data: step } = useQuery({
    queryKey: ['admin', 'tenant', tenantId, 'setup-step'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tailor_requests')
        .select('onboarding_step')
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as { onboarding_step: number | null } | null)?.onboarding_step ?? null;
    },
    staleTime: 60_000,
  });
  if (step === null || step === undefined) return null;
  const complete = step >= 4;
  return (
    <span
      data-setup-state={complete ? 'complete' : 'incomplete'}
      className={cn(
        'text-sm font-black px-2 py-0.5 rounded-full border',
        complete ? 'bg-[var(--seen-success-bg)] text-success border-success/20' : 'bg-[var(--seen-warning-bg)] text-warning border-warning/25',
      )}
    >
      {complete ? t('saas.tenant_page.setup_complete') : t('saas.tenant_page.setup_incomplete')}
    </span>
  );
}
