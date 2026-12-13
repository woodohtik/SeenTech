/**
 * SaaSWithdrawals — مراجعة طلبات سحب الإحالة (داشبورد إدارة سين)
 * -------------------------------------------------------------
 * يعرض الطلبات «قيد المراجعة» مع الآيبان والمبلغ. الأدمن يوافق (بعد التحويل) أو يرفض (يُرجع الرصيد).
 * التوصيل: ضمن لوحة الأدمن (SuperAdminDashboard / SaaSLayout) — مسار مثل /admin/withdrawals.
 */

import { useEffect, useState } from 'react';
import { listPendingWithdrawals, processWithdrawal, type Withdrawal } from '../services/referralService';
import { listPendingPartnerWithdrawals, processPartnerWithdrawal } from '../services/partnerReferralService';
import { useTranslation } from 'react-i18next';

import { isRtlLang } from '../lib/direction';
import { useConfirm } from '../contexts/ConfirmContext';
import { cn } from '../lib/utils';
import { ownMessageOr } from '../lib/userFacingError';
import { ResponsiveTable } from './ui/ResponsiveTable';

type WithdrawalRow = Withdrawal & { source: 'tenant' | 'partner' };

export default function SaaSWithdrawals() {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const { confirm, promptText } = useConfirm();

  const [rows, setRows] = useState<WithdrawalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  async function load() {
    setLoading(true);
    // allSettled عمداً، لا Promise.all -- فشل RPC الشركاء (مثلاً المايجريشن لم
    // تُطبَّق بعد على بيئة ما، أو الدور الحالي billing_admin لا super_admin)
    // يجب ألا يُخفي قائمة سحوبات التجار، التي تعمل بشكل مستقل تماماً عنها.
    const [tenantRes, partnerRes] = await Promise.allSettled([
      listPendingWithdrawals(),
      listPendingPartnerWithdrawals(),
    ]);
    const tenantRows = tenantRes.status === 'fulfilled' ? tenantRes.value : [];
    const partnerRows = partnerRes.status === 'fulfilled' ? partnerRes.value : [];
    if (tenantRes.status === 'rejected' && partnerRes.status === 'rejected') {
      showToast(t('saas.failed'), 'error');
    } else if (partnerRes.status === 'rejected') {
      console.warn('[saas-withdrawals] failed to load partner withdrawals:', partnerRes.reason);
    } else if (tenantRes.status === 'rejected') {
      console.warn('[saas-withdrawals] failed to load tenant withdrawals:', tenantRes.reason);
    }
    const merged: WithdrawalRow[] = [
      ...tenantRows.map(w => ({ ...w, source: 'tenant' as const })),
      ...partnerRows.map(w => ({ ...w, source: 'partner' as const })),
    ].sort((a, b) => new Date(a.requested_at).getTime() - new Date(b.requested_at).getTime());
    setRows(merged);
    setLoading(false);
  }
  const [toast, setToast] = useState<{message: string, type: 'success'|'error'} | null>(null);
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => { load(); }, []);

  async function act(id: string, approve: boolean) {
    const row = rows.find(r => r.id === id);
    if (!row) return;
    if (approve) {
      const ok = await confirm({ description: t('saas.approve_withdrawal_confirm', 'سيتم اعتماد هذا السحب كـ"تم التحويل" -- تأكَّد أنك حوَّلت المبلغ فعلياً قبل المتابعة، فهذا الإجراء لا رجعة فيه.'), danger: true });
      if (!ok) return;
    }
    const note = approve
      ? t('saas.success')
      : ((await promptText({ description: t('saas.rejection_reason_prompt') })) || t('saas.rejection_reason_default'));
    setBusyId(id);
    try {
      if (row.source === 'partner') {
        await processPartnerWithdrawal(id, approve, note);
      } else {
        await processWithdrawal(id, approve, note);
      }
      await load();
    } catch (e: any) {
      showToast(ownMessageOr(e, t('saas.failed')), 'error');
    } finally {
      setBusyId('');
    }
  }

  const cellAlign = isRtl ? 'text-right' : 'text-left';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="p-6 text-content">
      <h2 className="text-[#0E2A42] font-black text-[26px] m-0">{t('saas.withdrawals_title')}</h2>
      <p className="text-content-muted text-[14.5px] mt-1.5 mb-5">{t('saas.withdrawals_subtitle')}</p>

      {loading ? (
        <div className="text-content-muted text-[15px] py-[30px] text-center bg-surface-muted rounded-2xl">{t('saas.loading')}</div>
      ) : rows.length === 0 ? (
        <div className="text-content-muted text-[15px] py-[30px] text-center bg-surface-muted rounded-2xl">{t('saas.no_withdrawals')}</div>
      ) : (
        <ResponsiveTable
          table={
            <table className="w-full border-collapse bg-surface rounded-2xl overflow-hidden border border-border">
              <thead>
                <tr>
                  {[
                    t('saas.date'),
                    t('saas.withdrawal_source', 'المصدر'),
                    t('saas.amount'),
                    t('saas.beneficiary'),
                    t('saas.iban'),
                    t('saas.action'),
                  ].map(h => (
                    <th key={h} className={cn('bg-[#0E2A42] text-white font-bold text-sm py-3 px-3.5', cellAlign)}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(w => (
                  <tr key={w.id}>
                    <td className={cn('py-3 px-3.5 border-b border-border text-[14.5px]', cellAlign)}>{new Date(w.requested_at).toLocaleDateString('en-GB')}</td>
                    <td className={cn('py-3 px-3.5 border-b border-border text-sm', cellAlign)}>
                      <span className={cn('rounded-full px-2.5 py-1 font-bold text-sm', w.source === 'partner' ? 'bg-brand/10 text-brand' : 'bg-surface-muted text-content-muted')}>
                        {w.source === 'partner' ? t('saas.withdrawal_source_partner', 'شريك إحالة') : t('saas.withdrawal_source_tenant', 'تاجر')}
                      </span>
                    </td>
                    <td className={cn('py-3 px-3.5 border-b border-border text-[14.5px] font-extrabold text-[#0E2A42]', cellAlign)}>{w.amount.toLocaleString('en-US')} {t('common.currency_word')}</td>
                    <td className={cn('py-3 px-3.5 border-b border-border text-[14.5px]', cellAlign)}>{w.beneficiary || '—'}</td>
                    <td className={cn('py-3 px-3.5 border-b border-border text-sm [direction:ltr]', cellAlign)}>{w.iban || '—'}</td>
                    <td className={cn('py-3 px-3.5 border-b border-border', cellAlign)}>
                      <button
                        disabled={busyId === w.id}
                        onClick={() => act(w.id, true)}
                        className={cn('bg-success text-white rounded-[9px] py-2 px-4 font-black text-sm cursor-pointer', isRtl ? 'ml-2' : 'mr-2')}
                      >
                        {t('saas.transferred')}
                      </button>
                      <button
                        disabled={busyId === w.id}
                        onClick={() => act(w.id, false)}
                        className="bg-transparent text-danger border border-danger rounded-[9px] py-2 px-3.5 font-bold text-sm cursor-pointer"
                      >
                        {t('saas.reject')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
          cards={
            // seen-superadmin-audit-2026-12-10-task.md, phase 3: a card each under 900px, nothing scrolls sideways.
            <ul className="space-y-3" data-withdrawal-cards="">
              {rows.map(w => (
                <li key={w.id} className="rounded-2xl border border-border bg-surface p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-content-muted font-bold">{new Date(w.requested_at).toLocaleDateString('en-GB')}</span>
                    <span className={cn('rounded-full px-2.5 py-1 font-bold', w.source === 'partner' ? 'bg-brand/10 text-brand' : 'bg-surface-muted text-content-muted')}>
                      {w.source === 'partner' ? t('saas.withdrawal_source_partner', 'شريك إحالة') : t('saas.withdrawal_source_tenant', 'تاجر')}
                    </span>
                  </div>
                  <div className="text-lg font-black text-content">{w.amount.toLocaleString('en-US')} {t('common.currency_word')}</div>
                  <div className="text-sm font-bold text-content">{w.beneficiary || '—'}</div>
                  <bdi dir="ltr" className="block text-sm text-content-muted break-all">{w.iban || '—'}</bdi>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" disabled={busyId === w.id} onClick={() => act(w.id, true)} className="min-h-11 bg-success text-white rounded-[9px] px-4 font-black text-sm cursor-pointer">{t('saas.transferred')}</button>
                    <button type="button" disabled={busyId === w.id} onClick={() => act(w.id, false)} className="min-h-11 bg-transparent text-danger border border-danger rounded-[9px] px-3.5 font-bold text-sm cursor-pointer">{t('saas.reject')}</button>
                  </div>
                </li>
              ))}
            </ul>
          }
        />
      )}
    </div>
  );
}
