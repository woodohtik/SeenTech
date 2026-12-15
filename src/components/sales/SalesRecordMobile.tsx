import { useTranslation } from 'react-i18next';
import type { Order } from '../../types';
import { PriceDisplay } from '../PriceDisplay';
import DateTimeDisplay from '../DateTimeDisplay';
import { saleStatusBadge, SaleNumber } from '../salesRecordLabels';
import { customerDisplayName } from '../../utils/fixedNames';
import { SaleTypeCell } from './SaleTypeCell';
import { ChipFilterBar } from '../mobile/list/ChipFilterBar';
import { ListCard, ListCards, type Tone } from '../mobile/list/ListCard';
import { PERIODS, periodLabelKey, periodOf, periodRange, type Period } from '../mobile/list/periods'; import { PhoneOnly } from '../mobile/ShellOnly';

/** A sale's badge as a card's tone: returned or cancelled red, partly returned amber, handed over green. */
export function saleTone(order: Order, label: string, t: (k: string) => string): Tone {
  if (label === t('sales_record.status_returned') || order.status === 'cancelled') return 'danger';
  if (label === t('sales_record.status_partly_returned')) return 'warning';
  return order.status === 'delivered' ? 'success' : 'brand';
}

/**
 * seen-mobile-first-task.md, phase 2: «سجل المبيعات» under 1024px -- the dates as chips (today, the week, the
 * month), a card per sale; a press opens the sale (its print, its PDF, WhatsApp). The pages stay the server's.
 */
export function SalesRecordMobile({ orders, range, onRange, onOpen, canIssue, onIssued }: {
  orders: Order[]; range: { start: string; end: string }; onRange: (r: { start: string; end: string }) => void; onOpen: (o: Order) => void;
  /** The sale's kind (a tax invoice, «فاتورة» with tax off) and its «إصدار», as in the table. */
  canIssue: boolean; onIssued: () => void;
}) {
  const { t } = useTranslation();
  const period = periodOf(range.start, range.end) ?? 'all';
  const pick = (p: Period) => { const [start, end] = periodRange(p); onRange({ start, end }); };
  return (
    <PhoneOnly><div className="lg:hidden">
      <ChipFilterBar chips={PERIODS.map((key) => ({ key, label: t(periodLabelKey(key)) }))} value={period} onChange={pick} label={t('mobile.orders.period')} />
      {orders.length === 0 ? (
        <p className="py-10 text-center text-sm font-bold text-content-muted">{t('pos.no_orders')}</p>
      ) : (
        <ListCards label={t('mobile.sales_record')}>
          {orders.map((o) => {
            const badge = saleStatusBadge(o, t);
            return (
              <ListCard
                key={o.id}
                title={customerDisplayName(o.customerName, t)}
                number={<SaleNumber order={o} t={t} />}
                meta={[<DateTimeDisplay key="d" date={o.orderDate} showTime size="xs" />, <span key="k" className="relative z-10"><SaleTypeCell order={o} t={t} canIssue={canIssue} onIssued={onIssued} compact /></span>]}
                status={{ label: badge.label, tone: saleTone(o, badge.label, t) }}
                figure={<b className="font-black text-content"><PriceDisplay amount={o.totalAmount} /></b>}
                onOpen={() => onOpen(o)}
                openLabel={customerDisplayName(o.customerName, t)}
              />
            );
          })}
        </ListCards>
      )}
    </div></PhoneOnly>
  );
}
