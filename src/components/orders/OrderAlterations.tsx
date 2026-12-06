import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, X } from 'lucide-react';
import { DialogFrame } from '../ui/DialogFrame';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { dateText } from '../../lib/dateText';

/**
 * «رجع للتعديل» (seen-reports-by-role-study.md, phase 4, question 5): a
 * delivered order brought back is recorded against its tailor, with the
 * reason (record_order_alteration; the counter, not a tailor). The tailor
 * marks it done (finish_order_alteration). The order's status and money do
 * not change. Shows nothing until the order is delivered or has a record.
 */
export interface AlterationRow { id: string; reason: string | null; created_by_name: string | null; created_at: string; done_at: string | null; tailor_id: string | null }

export function useOrderAlterations(orderId: string) {
  return useQuery({
    queryKey: ['order_alterations', orderId], enabled: !!orderId, staleTime: 30_000,
    queryFn: async (): Promise<AlterationRow[]> => {
      const { data, error } = await supabase.from('order_alterations' as any)
        .select('id, reason, created_by_name, created_at, done_at, tailor_id').eq('order_id', orderId).order('created_at', { ascending: false });
      if (error) throw error;
      return (data as any[]) || [];
    },
  });
}

/** The order's tailor's name, for «ينحسب على الخياط». */
function useOrderTailorName(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['order_tailor_name', orderId], enabled: enabled && !!orderId, staleTime: 60_000,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.from('orders').select('assigned_tailor_id').eq('id', orderId).maybeSingle();
      if (error) throw error;
      const id = (data as any)?.assigned_tailor_id;
      if (!id) return null;
      const { data: st } = await supabase.from('staff').select('name').eq('id', id).maybeSingle();
      return (st as any)?.name ?? null;
    },
  });
}

export function OrderAlterations({ order, canRecord, canFinishAll, staffId }: {
  order: { id: string; status: string }; canRecord: boolean; canFinishAll: boolean; staffId?: string | null;
}) {
  const { t } = useTranslation();
  const { success, handleError } = useToast();
  const qc = useQueryClient();
  const q = useOrderAlterations(order.id);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const tailorName = useOrderTailorName(order.id, open).data;
  const rows = q.data ?? [];
  const delivered = ['delivered', 'partial_delivered'].includes(order.status);
  if (!delivered && rows.length === 0) return null;
  if (!canRecord && rows.length === 0) return null;

  const refresh = () => qc.invalidateQueries({ queryKey: ['order_alterations', order.id] });
  const save = async () => {
    setSaving(true);
    try {
      const { error } = await supabase.rpc('record_order_alteration' as any, { p_order_id: order.id, p_reason: reason });
      if (error) throw error;
      success(t('orders.alterations.saved'));
      setOpen(false); setReason('');
      await refresh();
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };
  const finish = async (id: string) => {
    try {
      const { error } = await supabase.rpc('finish_order_alteration' as any, { p_id: id });
      if (error) throw error;
      success(t('orders.alterations.finished'));
      await refresh();
    } catch (e) { handleError(e); }
  };

  return (
    <section className="p-6 rounded-3xl border-2 border-border bg-surface space-y-3" data-testid="order-alterations">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-black text-content flex items-center gap-2"><RotateCcw size={18} className="text-warning" aria-hidden="true" />{t('orders.alterations.title')}</h3>
        {canRecord && delivered && (
          <button type="button" onClick={() => setOpen(true)} data-testid="record-alteration"
            className="min-h-11 px-4 rounded-xl border-2 border-warning text-warning text-sm font-bold hover:bg-warning/10">{t('orders.alterations.record')}</button>
        )}
      </div>
      {rows.length > 0 && (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-12 px-4 py-2 rounded-xl border border-border">
              <span className="font-bold text-content">{r.reason || '—'}</span>
              <span className="text-sm text-content-muted">{dateText(r.created_at)}</span>
              {r.created_by_name && <span className="text-sm text-content-muted">{t('orders.alterations.by', { name: r.created_by_name })}</span>}
              <span className="ms-auto">
                {r.done_at ? <span className="text-sm font-bold text-success">{t('orders.alterations.done')}</span>
                  : (canFinishAll || (staffId && r.tailor_id === staffId)) ? (
                    <button type="button" onClick={() => void finish(r.id)} className="min-h-11 px-3 rounded-xl bg-success/10 text-success text-sm font-bold hover:bg-success/20">{t('orders.alterations.finish')}</button>
                  ) : <span className="text-sm font-bold text-warning">{t('orders.alterations.open')}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <DialogFrame onClose={() => setOpen(false)} labelledBy="alteration-title"
          overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
          panelClassName="bg-surface w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2 id="alteration-title" className="text-lg font-black text-content">{t('orders.alterations.record')}</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted"><X size={20} /></button>
          </div>
          <p className="text-sm font-bold text-content-muted">{tailorName ? t('orders.alterations.counts_on', { name: tailorName }) : t('orders.alterations.no_tailor')}</p>
          <div className="space-y-1">
            <label htmlFor="alteration-reason" className="block text-sm font-bold text-content">{t('orders.alterations.reason')}</label>
            <textarea id="alteration-reason" value={reason} maxLength={500} rows={3} onChange={(e) => setReason(e.target.value)}
              placeholder={t('orders.alterations.reason_hint')} className="w-full px-3 py-2 rounded-xl border border-border bg-surface text-content" />
          </div>
          <button type="button" onClick={() => void save()} disabled={saving}
            className="w-full min-h-12 rounded-xl bg-brand text-white font-bold disabled:opacity-60">{t('orders.alterations.save')}</button>
        </DialogFrame>
      )}
    </section>
  );
}
