import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { dateText } from '../../lib/dateText';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

/**
 * A shift left open (seen-full-live-test-2026-12-13-task.md, م3, ق1): one was open from 07/11 for
 * 36 days with only a small «مفتوحة من يوم سابق», so its Z report and cash differences meant nothing.
 * Over 24 hours, a yellow banner on «الرئيسية» and «الصندوق»; over 48, red, and a dialog once a day.
 * Selling is never stopped.
 */
export type ShiftAge = 'fresh' | 'stale' | 'old';
const HOUR = 3600_000;

export function shiftAge(startTime: string, now: Date = new Date()): ShiftAge {
  const hours = (now.getTime() - new Date(startTime).getTime()) / HOUR;
  return hours > 48 ? 'old' : hours > 24 ? 'stale' : 'fresh';
}

export interface OpenShift { id: string; staffName: string; startTime: string }

const dayKey = (tenantId: string, now: Date) =>
  `seen:stale-shift-dialog:${tenantId}:${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

function seenToday(key: string): boolean {
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
}

/** The banner's link to «الصندوق», none on «الصندوق» itself (the staging trial, 13/12). */
function GoToCash({ label }: { label: string }) {
  if (useLocation().pathname.startsWith('/sales')) return null;
  return <Link to="/sales" className="shrink-0 underline">{label}</Link>;
}

export function StaleShiftBanner({ shift, tenantId, now = new Date() }: { shift: OpenShift | null; tenantId: string; now?: Date }) {
  const { t } = useTranslation();
  const age = shift ? shiftAge(shift.startTime, now) : 'fresh';
  const key = dayKey(tenantId, now);
  const [dialog, setDialog] = useState(() => age === 'old' && !seenToday(key));
  if (!shift || age === 'fresh') return null;

  const words = { name: shift.staffName, since: dateText(shift.startTime) };
  const close = () => {
    try { localStorage.setItem(key, '1'); } catch { /* private mode: it shows again, no harm */ }
    setDialog(false);
  };
  const old = age === 'old';
  return (
    <>
      <div role="status" data-tone={old ? 'danger' : 'warning'}
        className={`mb-4 flex flex-wrap items-center gap-3 rounded-2xl border p-4 text-sm font-bold ${old
          ? 'border-danger/20 bg-[var(--seen-danger-bg)] text-danger'
          : 'border-warning/20 bg-[var(--seen-warning-bg)] text-warning'}`}>
        <AlertTriangle size={18} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">{t('sales.stale_shift_banner', words)}</span>
        <GoToCash label={t('sales.stale_shift_go')} />
      </div>
      <Modal isOpen={dialog} onClose={close} title={t('sales.stale_shift_dialog_title')} maxWidth="sm"
        footer={(
          <div className="flex gap-3">
            <Link to="/sales" onClick={close} className="inline-flex flex-1 items-center justify-center rounded-xl bg-primary px-4 py-2.5 font-bold text-white">
              {t('sales.stale_shift_go')}
            </Link>
            <Button variant="secondary" className="flex-1" onClick={close}>{t('sales.stale_shift_later')}</Button>
          </div>
        )}>
        <p className="text-sm text-content-muted">{t('sales.stale_shift_dialog_body', words)}</p>
      </Modal>
    </>
  );
}

/** The shop's oldest open shift, for those who see the shifts. */
async function loadOldestOpenShift(tenantId: string): Promise<OpenShift | null> {
  const { data, error } = await supabase.from('shifts').select('id, staff_name, start_time')
    .eq('tenant_id', tenantId).eq('status', 'open').order('start_time').limit(1);
  if (error) throw error;
  const row = (data || [])[0] as { id: string; staff_name: string; start_time: string } | undefined;
  return row ? { id: row.id, staffName: row.staff_name, startTime: row.start_time } : null;
}

export function StaleShiftNotice({ tenantId }: { tenantId: string }) {
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff);
  const sees = hasPermission('shifts.manage') || hasPermission('sales.view');
  const { data } = useQuery({
    queryKey: ['oldest_open_shift', tenantId], enabled: !!tenantId && sees, staleTime: 60_000,
    queryFn: () => loadOldestOpenShift(tenantId),
  });
  if (!sees || !data) return null;
  return <StaleShiftBanner shift={data} tenantId={tenantId} />;
}
