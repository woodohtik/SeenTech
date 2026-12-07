import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CheckCircle2, Coins, Layers, RotateCcw, Scissors } from 'lucide-react';
import Header from '../Header';
import { useStaff } from '../../contexts/StaffContext';
import { useToast } from '../../contexts/ToastContext';
import { useDirection } from '../../lib/direction';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { supabase } from '../../lib/supabase/client';
import { dateText } from '../../lib/dateText';
import { localDateKey } from '../../utils/orderLateness';
import { getStageLabel } from '../../utils/orderStage';
import { byStage, cuttingList, donePieces, dueSoon, lateMine, type MyOrder } from '../../utils/myWorkReadings';
import { HomeEmpty, HomeSection } from '../home/cards/HomeSection';
import { StatCard } from '../ui/StatCard';
import { PriceDisplay } from '../PriceDisplay';
import { useCanCut, useMyWork } from './useMyWork';
import { useHasMyWork } from './useHasMyWork';
import { OrdersTabs } from '../orders/OrdersTabs';

/**
 * «شغلي» (seen-reports-by-role-study.md, sections 3.5 and 3.6, phase 4):
 * where the tailor starts. My orders by stage, what is due today and
 * tomorrow, my late orders, what I finished, what came back to me for
 * alteration, and my own commission -- no order's price, no other tailor's
 * figures. Whoever has «يقص» also gets «للقص».
 *
 * It is a tab of «الطلبات» (seen-quick-start-and-no-scroll-order-task.md,
 * phase 2): the page's title is the orders', the tabs are theirs, and whoever
 * has no work here (myWork/useHasMyWork) is sent to the orders.
 */
export default function MyWork({ tenantId }: { tenantId: string }) {
  const { t, i18n } = useTranslation();
  const { dir } = useDirection();
  const { currentStaff } = useStaff();
  const { success, handleError } = useToast();
  const qc = useQueryClient();
  const { workflowStages } = useVerticalConfig();
  const mine = useHasMyWork(currentStaff?.id);
  const canCut = useCanCut(currentStaff?.id);
  const q = useMyWork(tenantId, currentStaff?.id, canCut.data);
  const d = q.data;

  const r = useMemo(() => d && {
    stages: byStage(d.orders, workflowStages),
    due: dueSoon(d.orders, workflowStages),
    late: lateMine(d.orders, workflowStages),
    done: donePieces(d.readyRows, d.readyPieces),
    cut: d.cutting && cuttingList(d.cutting.orders, d.cutting.lines, d.cutting.fabricNames, d.cutting.shortOrders),
  }, [d, workflowStages]);

  const label = (k: string) => getStageLabel(k, workflowStages, i18n.language, (key) => t(`common.status_${key}`, key));
  const today = localDateKey(new Date());
  const finish = async (id: string) => {
    try {
      const { error } = await supabase.rpc('finish_order_alteration' as any, { p_id: id });
      if (error) throw error;
      success(t('orders.alterations.finished'));
      await qc.invalidateQueries({ queryKey: ['my_work'] });
    } catch (e) { handleError(e); }
  };
  const row = 'flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-border';
  const orderRow = (o: MyOrder, extra?: React.ReactNode) => (
    <li key={o.id} className={row}>
      <span className="font-black text-content tabular-nums">#{o.orderNumber}</span>
      <span className="font-bold text-content">{o.customerName}</span>
      <span className="text-sm text-content-muted">{label(String(o.status_key ?? o.status ?? ''))}</span>
      <span className="text-sm text-content-muted">{t('my_work.pieces', { count: o.pieces })}</span>
      <span className="ms-auto text-sm font-bold text-content-muted">{extra ?? (o.deliveryDate ? dateText(o.deliveryDate) : '')}</span>
    </li>
  );

  if (mine.settled && !mine.has) return <Navigate to="/orders" replace />;
  return (
    <div className="space-y-6" dir={dir} data-testid="my-work">
      <Header tenantId={tenantId} title={t('common.orders')} subtitle={t('my_work.subtitle')}>
        <OrdersTabs active="my_work" />
      </Header>
      {q.isError || canCut.isError ? <HomeEmpty>{t('my_work.load_failed')}</HomeEmpty> : !d || !r ? <HomeEmpty>{t('my_work.loading')}</HomeEmpty> : (
        <>
          <div className="grid grid-cols-2 main-1024:grid-cols-4 gap-4">
            <StatCard id="my-done-today" label={`${t('my_work.done')} · ${t('my_work.done_today')}`} value={t('my_work.pieces', { count: r.done.today })} icon={<CheckCircle2 size={20} aria-hidden="true" />} />
            <StatCard id="my-done-week" label={t('my_work.done_week')} value={t('my_work.pieces', { count: r.done.week })} icon={<CheckCircle2 size={20} aria-hidden="true" />} />
            <StatCard id="my-done-month" label={t('my_work.done_month')} value={t('my_work.pieces', { count: r.done.month })} icon={<CheckCircle2 size={20} aria-hidden="true" />} />
            <StatCard id="my-commission" label={t('my_work.commission')} value={<PriceDisplay amount={d.commission.amount} />}
              icon={<Coins size={20} aria-hidden="true" />} footer={t('my_work.commission_pieces', { count: d.commission.pieces })} />
          </div>

          <HomeSection testId="my-by-stage" title={t('my_work.by_stage')} icon={<Layers size={18} className="text-brand" aria-hidden="true" />}>
            {r.stages.length === 0 ? <HomeEmpty>{t('my_work.nothing_open')}</HomeEmpty> : (
              <ul className="flex flex-wrap gap-2">
                {r.stages.map((s) => (
                  <li key={s.key} className="min-h-11 px-4 py-2 rounded-xl border border-border bg-surface">
                    <span className="font-black text-content">{label(s.key)}</span>
                    <span className="text-sm text-content-muted ms-2">{t('my_work.stage_line', { pieces: s.pieces, orders: s.orders })}</span>
                  </li>
                ))}
              </ul>
            )}
          </HomeSection>

          <div className="grid grid-cols-1 main-1024:grid-cols-2 gap-4">
            <HomeSection testId="my-due-soon" title={t('my_work.due_soon')} icon={<CalendarClock size={18} className="text-brand" aria-hidden="true" />}>
              {r.due.length === 0 ? <HomeEmpty>{t('my_work.nothing_due')}</HomeEmpty> : (
                <ul className="space-y-1.5">{r.due.map((o) => orderRow(o, (o.deliveryDate ?? '').slice(0, 10) === today ? t('my_work.today') : t('my_work.tomorrow')))}</ul>
              )}
            </HomeSection>
            <HomeSection testId="my-late" title={t('my_work.late')} icon={<AlertTriangle size={18} className="text-danger" aria-hidden="true" />}>
              {r.late.length === 0 ? <HomeEmpty>{t('my_work.nothing_late')}</HomeEmpty> : <ul className="space-y-1.5">{r.late.map((o) => orderRow(o))}</ul>}
            </HomeSection>
          </div>

          <HomeSection testId="my-alterations" title={t('my_work.alterations')} icon={<RotateCcw size={18} className="text-warning" aria-hidden="true" />}>
            {d.alterations.length === 0 ? <HomeEmpty>{t('my_work.no_alterations')}</HomeEmpty> : (
              <ul className="space-y-1.5">
                {d.alterations.map((a) => (
                  <li key={a.id} className={row}>
                    <span className="font-black text-content tabular-nums">#{a.orderNumber}</span>
                    <span className="font-bold text-content">{a.customerName}</span>
                    <span className="text-sm text-content">{a.reason || '—'}</span>
                    <span className="text-sm text-content-muted">{dateText(a.createdAt)}</span>
                    <span className="ms-auto">
                      {a.doneAt ? <span className="text-sm font-bold text-success">{t('orders.alterations.done')}</span> : (
                        <button type="button" onClick={() => void finish(a.id)} className="min-h-11 px-3 rounded-xl bg-success/10 text-success text-sm font-bold hover:bg-success/20">{t('orders.alterations.finish')}</button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </HomeSection>

          {r.cut && d.cutting && (
            <HomeSection testId="my-cutting" title={t('my_work.cutting')} icon={<Scissors size={18} className="text-brand" aria-hidden="true" />}
              action={<span className="text-sm font-bold text-content-muted">{t('my_work.cut_today', { count: d.cutting.cutToday })}</span>}>
              {r.cut.length === 0 ? <HomeEmpty>{t('my_work.nothing_to_cut')}</HomeEmpty> : (
                <ul className="space-y-1.5">
                  {r.cut.map(({ order: o, fabrics, short }) => (
                    <li key={o.id} className={row} data-short={short || undefined}>
                      <span className="font-black text-content tabular-nums">#{o.orderNumber}</span>
                      <span className="font-bold text-content">{o.customerName}</span>
                      {fabrics.map((f) => <span key={f.name} className="text-sm text-content">{f.name} · {t('my_work.meters', { count: f.meters })}</span>)}
                      {short && <span className="text-sm font-black text-danger">{t('my_work.fabric_short')}</span>}
                      <span className="ms-auto text-sm font-bold text-content-muted">{o.deliveryDate ? dateText(o.deliveryDate) : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </HomeSection>
          )}
        </>
      )}
    </div>
  );
}
