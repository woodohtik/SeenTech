import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileDown, FileSpreadsheet, FileText, Info, Link2, MoreHorizontal, Printer, Ruler, Trash2 } from 'lucide-react';
import type { MeasurementUnit } from '../../../utils/measurementUnits';
import { useMeasurementSheetExport } from '../../measurements/useMeasurementSheetExport';
import { orderSheetPieces } from '../orderMeasurementSheet';
import type { Order } from '../../../types';
import type { WorkflowStage } from '../../../types/expansion';
import { localeOf } from '../../../lib/direction';
import { getOrderPhase } from '../../../utils/orderStage';
import { isLateOrder } from '../../../utils/orderLateness';
import { getOrderStatusDisplay } from '../../orderStatusConfig';
import ShiftIndicator from '../../shift/ShiftIndicator';
import { Sheet, SheetItem } from '../../mobile/Sheet';
import { ChipFilterBar, chipClass } from '../../mobile/list/ChipFilterBar';
import { Link } from 'react-router-dom';
import { useStaff } from '../../../contexts/StaffContext';
import { useHasMyWork } from '../../myWork/useHasMyWork';
import { MY_WORK_PATH } from '../OrdersTabs';
import { FilterRow, FilterSheet } from '../../mobile/list/FilterSheet';
import { ListCard, ListCards, type Tone } from '../../mobile/list/ListCard';
import { ActionSheet, type SheetAction } from '../../mobile/list/ActionSheet';
import { cardAction, chipMatches, orderChips } from './orderCardRules';
import { PERIODS, periodLabelKey, periodRange, type Period } from '../../mobile/list/periods'; import { PhoneOnly } from '../../mobile/ShellOnly';

type Payment = 'all' | 'due' | 'paid';
const PAGE = 20;
export { periodRange };

export interface OrdersMobileProps {
  tenantId: string;
  /** Every order: the chips count them, in the tab chosen. */
  orders: Order[];
  /** What the page's filters leave (search, stage, dates, tab). */
  shown: Order[];
  tab: 'active' | 'completed';
  onTab: (tab: 'active' | 'completed') => void;
  status: string;
  onStatus: (status: string) => void;
  onRange: (start: string, end: string) => void;
  stages: WorkflowStage[];
  statuses: string[];
  money: (amount: number | null | undefined) => React.ReactNode;
  can: { update: boolean; invoice: boolean; details: boolean; remove: boolean; prices: boolean };
  /** An order's measurements, for «ورقة المقاسات» (OrdersList's orderMeasurements); absent for whoever may not see them. */
  measurements?: (order: Order) => object | null | undefined;
  unit?: MeasurementUnit;
  on: {
    details: (o: Order) => void; invoice: (o: Order) => void; print: (o: Order) => void; track: (o: Order) => void;
    status: (id: string, status: string) => void; remove: (id: string, orderNumber: string) => void; exportAll: () => void;
  };
}

/**
 * seen-mobile-first-task.md, phase 2: «الطلبات» under 1024px -- a row of chips (the stages, «متأخر»), the
 * other filters in a sheet, and a card per order with ONE button; a press on the card opens all its
 * actions. Spec: docs/responsive/specs/mobile-list.md. Above 1024 the page's list is unchanged.
 */
export function OrdersMobile({ tenantId, orders, shown, tab, onTab, status, onStatus, onRange, stages, statuses, money, can, on, measurements, unit = 'cm' }: OrdersMobileProps) {
  const { t, i18n } = useTranslation();
  const now = useMemo(() => new Date(), []);
  const [late, setLate] = useState(false);
  const [period, setPeriod] = useState<Period>('all');
  const [payment, setPayment] = useState<Payment>('all');
  const [sheet, setSheet] = useState<'filter' | 'tools' | null>(null);
  const [chosen, setChosen] = useState<Order | null>(null);
  const [limit, setLimit] = useState(PAGE);
  // «شغلي» (OrdersTabs on a computer): for whoever has work, a chip-sized link in the chips' row.
  const myWork = useHasMyWork(useStaff().currentStaff?.id);
  const sheetExport = useMeasurementSheetExport();

  const label = (key: string) => (key === 'all' || key === 'late' ? t(`mobile.orders.${key}`) : t(getOrderStatusDisplay(key, stages).labelKey));
  const inTab = orders.filter((o) => (o.status === 'delivered' || o.status === 'cancelled') === (tab === 'completed'));
  const chip = late ? 'late' : status || 'all';
  const chips = orderChips(inTab, stages, statuses, now, label, chip);
  const visible = shown.filter((o) => (!late || chipMatches('late', o, stages, now))
    && (payment === 'all' || (payment === 'due' ? o.remainingAmount > 0 : o.remainingAmount <= 0)));
  const filtersOn = Number(tab === 'completed') + Number(period !== 'all') + Number(payment !== 'all');

  const pick = (key: string) => { setLimit(PAGE); setLate(key === 'late'); onStatus(key === 'all' || key === 'late' ? '' : key); };
  const choosePeriod = (p: Period) => { setLimit(PAGE); setPeriod(p); onRange(...periodRange(p, now)); };
  const clear = () => { pick('all'); choosePeriod('all'); setPayment('all'); onTab('active'); };

  const date = (iso: string) => new Date(iso).toLocaleDateString(localeOf(i18n.language), { day: 'numeric', month: 'short' });
  const tone = (o: Order): Tone => {
    const phase = getOrderPhase(o, stages);
    if (phase === 'cancelled') return 'neutral';
    if (phase === 'delivered') return 'success';
    if (isLateOrder(o, stages, now)) return 'danger';
    return phase === 'ready' ? 'success' : phase === 'received' ? 'neutral' : 'brand';
  };
  const primary = (o: Order) => {
    const action = can.update ? cardAction(o, stages, statuses, now) : null;
    if (!action) return undefined;
    if (action.kind === 'message') return { label: t('mobile.orders.message'), onClick: () => on.track(o), quiet: true };
    return { label: t(action.kind === 'deliver' ? 'mobile.orders.deliver' : 'mobile.orders.next_status'), onClick: () => on.status(o.id, action.to), quiet: action.kind === 'next' };
  };
  // «ورقة المقاسات» (OrderSheetButton on a computer's row): the same sheet, printed or as a PDF.
  const sheetActions = (o: Order): SheetAction[] => {
    const pieces = measurements ? orderSheetPieces(o, measurements(o)) : [];
    if (pieces.length === 0) return [];
    const go = (mode: 'print' | 'pdf') => () => void sheetExport.run(mode, { kind: 'filled', pieces, customerName: o.customerName, orderNumber: o.orderNumber, unit });
    const name = t('measurement_sheet.button');
    return [
      { key: 'sheet_print', label: `${name}: ${t('measurement_sheet.print')}`, icon: <Ruler size={20} />, onClick: go('print') },
      { key: 'sheet_pdf', label: `${name}: ${t('measurement_sheet.download')}`, icon: <FileDown size={20} />, onClick: go('pdf') },
    ];
  };
  const actions = (o: Order): SheetAction[] => [
    ...(can.details ? [{ key: 'details', label: t('orders.details'), icon: <Info size={20} />, onClick: () => on.details(o) }] : []),
    ...(can.invoice ? [
      { key: 'invoice', label: t('orders.view_invoice'), icon: <FileText size={20} />, onClick: () => on.invoice(o) },
      { key: 'print', label: t('orders.print'), icon: <Printer size={20} />, onClick: () => on.print(o) },
    ] : []),
    ...(o.trackingToken ? [{ key: 'track', label: t('mobile.orders.tracking'), icon: <Link2 size={20} />, onClick: () => on.track(o) }] : []),
    ...sheetActions(o),
    ...(can.remove ? [{ key: 'delete', label: t('common.delete'), icon: <Trash2 size={20} />, onClick: () => on.remove(o.id, String(o.orderNumber ?? '')), danger: true }] : []),
  ];
  const main = chosen ? primary(chosen) : undefined;

  return (
    <PhoneOnly><div className="lg:hidden">
      <ChipFilterBar
        chips={chips} value={chip} onChange={pick} label={t('mobile.orders.chips')}
        onFilter={() => setSheet('filter')} filtersOn={filtersOn}
        end={(<>
          {myWork.has && <Link to={MY_WORK_PATH} className={`${chipClass(false)} ms-1`}>{t('my_work.title')}</Link>}
          <button type="button" onClick={() => setSheet('tools')} aria-label={t('mobile.page_tools')} className="ms-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-content-muted active:bg-content/5">
            <MoreHorizontal size={20} aria-hidden />
          </button>
        </>)}
      />
      {visible.length === 0 ? (
        <p className="py-10 text-center text-sm font-bold text-content-muted">{t('common.no_results')}</p>
      ) : (
        <ListCards label={t('common.orders')}>
          {visible.slice(0, limit).map((o) => (
            <ListCard
              key={o.id}
              title={o.customerName}
              number={o.orderNumber ? `#${o.orderNumber}` : undefined}
              meta={[o.deliveryDate ? t('mobile.orders.due_on', { date: date(o.deliveryDate) }) : null, can.prices ? money(o.totalAmount) : null].filter(Boolean) as React.ReactNode[]}
              status={{ label: isLateOrder(o, stages, now) ? t('mobile.orders.late') : t(getOrderStatusDisplay(o.status, stages).labelKey), tone: tone(o) }}
              figure={!can.prices ? undefined : o.remainingAmount > 0
                ? <>{t('mobile.orders.remaining')} <b className="font-black text-danger">{money(o.remainingAmount)}</b></>
                : <b className="font-extrabold text-success">{t('mobile.orders.paid_full')}</b>}
              primary={primary(o)}
              onOpen={() => setChosen(o)}
            />
          ))}
        </ListCards>
      )}
      {visible.length > limit && (
        <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="mt-3 h-11 w-full rounded-xl border border-border bg-surface text-sm font-black text-brand">
          {t('mobile.list_more')}
        </button>
      )}

      <FilterSheet open={sheet === 'filter'} onClose={() => setSheet(null)} title={t('mobile.orders.filter_title')} results={visible.length} onClear={clear}>
        <FilterRow label={t('mobile.orders.view')} value={tab} onChange={(v) => { setLimit(PAGE); onTab(v); }}
          chips={[{ key: 'active', label: t('orders.active_orders') }, { key: 'completed', label: t('orders.completed_orders') }]} />
        <FilterRow label={t('mobile.orders.period')} value={period} onChange={choosePeriod}
          chips={PERIODS.map((key) => ({ key, label: t(periodLabelKey(key)) }))} />
        {can.prices && (
          <FilterRow label={t('mobile.orders.payment')} value={payment} onChange={(v) => { setLimit(PAGE); setPayment(v); }}
            chips={(['all', 'due', 'paid'] as const).map((key) => ({ key, label: t(key === 'all' ? 'mobile.orders.payment_all' : `mobile.orders.${key}`) }))} />
        )}
      </FilterSheet>

      <Sheet open={sheet === 'tools'} onClose={() => setSheet(null)} title={t('mobile.page_tools')}>
        <div className="px-1 pb-2"><ShiftIndicator tenantId={tenantId} /></div>
        <SheetItem icon={<FileSpreadsheet size={20} className="text-success" />} onClick={() => { setSheet(null); on.exportAll(); }}>{t('orders.export_excel')}</SheetItem>
      </Sheet>

      <ActionSheet
        open={!!chosen}
        onClose={() => setChosen(null)}
        title={chosen ? <>{chosen.customerName} {chosen.orderNumber && <span className="font-bold text-content-muted" dir="ltr">#{chosen.orderNumber}</span>}</> : ''}
        head={chosen && can.prices ? (
          <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface-muted p-3 text-center text-[0.8125rem]">
            <div><dt className="text-content-muted">{t('mobile.orders.total')}</dt><dd className="font-black">{money(chosen.totalAmount)}</dd></div>
            <div><dt className="text-content-muted">{t('mobile.orders.amount_paid')}</dt><dd className="font-black">{money(chosen.paidAmount)}</dd></div>
            <div><dt className="text-content-muted">{t('mobile.orders.remaining')}</dt><dd className={`font-black ${Number(chosen.remainingAmount) > 0 ? 'text-danger' : 'text-success'}`}>{money(chosen.remainingAmount)}</dd></div>
          </dl>
        ) : undefined}
        actions={chosen ? actions(chosen) : []}
        main={main}
      >
        {chosen && can.update && (
          <div className="px-1 pb-3">
            <FilterRow label={t('mobile.orders.change_status')} value={chosen.status} onChange={(s) => { const id = chosen.id; setChosen(null); on.status(id, s); }}
              chips={statuses.map((key) => ({ key, label: t(getOrderStatusDisplay(key, stages).labelKey) }))} />
          </div>
        )}
      </ActionSheet>
    </div></PhoneOnly>
  );
}
