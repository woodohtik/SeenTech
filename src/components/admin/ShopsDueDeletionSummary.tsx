import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { dueDeletionQuery } from '../superadmin/adminData';
import { Modal } from '../ui/Modal';
import ShopsDueDeletion, { type DueShop } from './ShopsDueDeletion';

/**
 * «محلات مستحقة الحذف» as one summary card on «التراخيص», the full list in a
 * window (seen-superadmin-audit-2026-12-10-task.md, phase 3 item 4). The list
 * and its steps are ShopsDueDeletion's, unchanged.
 */
export default function ShopsDueDeletionSummary() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  // The bell reads the same list (superadmin/saasAlerts.ts): one shared read.
  const { data, isError } = useQuery(dueDeletionQuery);
  const rows = isError || !data ? null : (data as unknown as DueShop[]);

  // Refused for everyone but the super admin: no card.
  if (rows === null) return null;
  const due = rows.filter((r) => r.is_due);
  const late = due.filter((r) => r.days_to_deadline <= 0).length;

  return (
    <section data-due-deletion-summary className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-5 main-640:flex-row main-640:items-center main-640:justify-between">
      <div className="flex items-center gap-3 min-w-0">
        <div className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center ${due.length ? 'bg-[var(--seen-danger-bg)] text-danger' : 'bg-surface-muted text-content-muted'}`}>
          <Trash2 size={20} />
        </div>
        <div className="min-w-0">
          <h3 className="text-base font-black text-content">{t('saas.console.due_deletion.title')}</h3>
          <p className="text-sm font-bold text-content-muted">
            {due.length === 0
              ? t('saas.console.due_deletion.none')
              : late > 0
                ? t('saas.console.due_deletion.count_late', { count: due.length, late })
                : t('saas.console.due_deletion.count', { count: due.length })}
          </p>
        </div>
      </div>
      {rows.length > 0 && (
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 shrink-0 rounded-xl border-2 border-border bg-surface px-4 text-sm font-black text-content hover:bg-surface-muted">
          {t('saas.console.due_deletion.open')}
        </button>
      )}
      <Modal isOpen={open} onClose={() => { setOpen(false); void qc.invalidateQueries({ queryKey: dueDeletionQuery.queryKey }); }} maxWidth="2xl" title={t('saas.console.due_deletion.title')}>
        <ShopsDueDeletion />
      </Modal>
    </section>
  );
}
