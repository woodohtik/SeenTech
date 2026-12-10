import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { DialogFrame } from '../../ui/DialogFrame';
import { useToast } from '../../../contexts/ToastContext';
import { deleteTestDataForTenant } from '../../../services/trialService';
import { handleFirestoreError, OperationType } from '../../../lib/appErrors';
import { explainOr } from '../../../lib/userFacingError';

/**
 * «حذف البيانات التجريبية» (seen-role-readings-gaps-task.md, phase 1): moved
 * from DashboardOwner.tsx. Marked data-test-tool -- the stylesheet shows it
 * only to a shop flagged for trials (lib/tenantRow.ts).
 */
export function DeleteTestDataButton({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);

  const run = async () => {
    setAsking(false);
    toast.info(t('dashboard.deleting_test_data', 'جاري حذف البيانات التجريبية...'));
    try {
      const result = await deleteTestDataForTenant(tenantId);
      if (result.success) {
        toast.success(t('dashboard.delete_test_data_success', { count: result.deletedCount }));
        // Every reading is counted again, and the rest of the app refreshes its own.
        void queryClient.invalidateQueries();
        window.dispatchEvent(new CustomEvent('data_cleared'));
      } else {
        toast.error(explainOr(result.error, t('dashboard.delete_test_data_error')));
      }
    } catch (error) {
      toast.error(t('dashboard.delete_test_data_error'));
      handleFirestoreError(error as any, OperationType.DELETE, 'test_data');
    }
  };

  return (
    <>
      <button data-test-tool type="button" onClick={() => setAsking(true)}
        className="min-h-11 flex items-center gap-1.5 main-640:gap-2 bg-[var(--seen-danger-bg)] text-danger px-3 main-640:px-4 py-2 rounded-xl main-640:rounded-2xl font-bold text-sm hover:bg-danger/15 transition-all border border-danger/20 shrink-0">
        <AlertTriangle size={15} />
        {t('dashboard.delete_test_data')}
      </button>
      {asking && (
        <DialogFrame onClose={() => setAsking(false)} labelledBy="delete-test-data-title"
          overlayClassName="flex items-center justify-center p-4 main-640:p-6"
          panelClassName="bg-surface w-full max-w-md rounded-3xl shadow-2xl p-8 text-center border border-border">
          <div className="w-20 h-20 bg-[var(--seen-danger-bg)] text-danger rounded-full flex items-center justify-center mx-auto mb-6"><AlertTriangle size={40} /></div>
          <h3 id="delete-test-data-title" className="text-2xl font-black text-content mb-2">{t('dashboard.delete_test_data')}</h3>
          <p className="text-content-muted font-bold mb-8 leading-relaxed">{t('dashboard.delete_test_data_desc')}</p>
          <div className="flex gap-3">
            <button type="button" onClick={run} className="flex-1 min-h-12 bg-danger text-white py-4 rounded-2xl font-black hover:bg-danger/80 transition-all">{t('dashboard.yes_delete')}</button>
            <button type="button" onClick={() => setAsking(false)} className="flex-1 min-h-12 bg-surface-muted text-content-muted py-4 rounded-2xl font-black hover:bg-surface-muted/80 transition-all border border-border">{t('common.cancel')}</button>
          </div>
        </DialogFrame>
      )}
    </>
  );
}
