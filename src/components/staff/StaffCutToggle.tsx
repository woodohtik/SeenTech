import React from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Scissors } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { cn } from '../../lib/utils';
import { useStaff } from '../../contexts/StaffContext';

/**
 * «يقص» (seen-reports-by-role-study.md, phase 4, question 1: no cutter
 * role): whoever has it gets «للقص» in «شغلي». The owner or admin sets it
 * (staff_column_protection_guard says so in the database too).
 */
export function StaffCutToggle({ staffId }: { staffId: string }) {
  const { t } = useTranslation();
  const canEdit = ['owner', 'admin'].includes(String(useStaff().currentStaff?.role || ''));
  const { success, handleError } = useToast();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['staff_can_cut', staffId], enabled: !!staffId, staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('staff').select('can_cut').eq('id', staffId).maybeSingle();
      if (error) throw error;
      return !!(data as any)?.can_cut;
    },
  });
  const on = !!q.data;
  const flip = async () => {
    try {
      const { error } = await supabase.from('staff').update({ can_cut: !on } as any).eq('id', staffId);
      if (error) throw error;
      success(t('staff.can_cut_saved'));
      await qc.invalidateQueries({ queryKey: ['staff_can_cut', staffId] });
    } catch (e) { handleError(e); }
  };
  if (!canEdit && !on) return null;
  return (
    <div className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-border bg-surface" data-testid="staff-can-cut">
      <div className="min-w-0">
        <p className="font-black text-content flex items-center gap-2"><Scissors size={16} className="text-brand" aria-hidden="true" />{t('staff.can_cut')}</p>
        <p className="text-sm text-content-muted">{t('staff.can_cut_hint')}</p>
      </div>
      <button type="button" role="switch" aria-checked={on} aria-label={t('staff.can_cut')} disabled={!canEdit || q.isLoading} onClick={() => void flip()}
        className={cn('shrink-0 w-14 h-8 rounded-full p-1 transition-colors min-h-8 disabled:opacity-60', on ? 'bg-brand' : 'bg-surface-muted border border-border')}>
        <span className={cn('block w-6 h-6 rounded-full bg-white shadow transition-transform', on ? 'translate-x-6 rtl:-translate-x-6' : '')} />
      </button>
    </div>
  );
}
