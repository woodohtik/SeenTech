import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeftRight, ClipboardCheck, PackageOpen, Scissors, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingRows } from '../../readings/ReadingRows';
import { ReadingBadge } from '../../readings/ReadingBadge';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import { ReadingNumber } from '../../readings/ReadingNumber';
import { PriceDisplay } from '../../PriceDisplay';
import { dateText } from '../../../lib/dateText';
import type { WarehouseData } from '../useWarehouseData';

/**
 * The warehouse keeper's cards (seen-reports-by-role-study.md, section 3.7),
 * one component each, on the readings' parts (seen-readings-design-task.md):
 * rows with a line between them, a status as a badge -- short is red, low amber.
 */

const SHOWN = 8;
const fmt = (n: number) => String(Math.round(n * 100) / 100);
const more = (n: number, to: string, label: string) => (n ? <Link to={to} className="inline-flex min-h-11 items-center text-brand underline">{label} (<ReadingNumber>{n}</ReadingNumber>)</Link> : undefined);

export function LowStockCard({ low }: { low: WarehouseData['low'] }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-low-stock" title={t('home.low_stock')} icon={<AlertTriangle aria-hidden="true" />} tone="warning"
      footer={more(low.length, '/inventory?filter=low_stock', t('home.open_inventory'))}>
      {low.length === 0 ? <ReadingEmpty>{t('home.nothing_low')}</ReadingEmpty> : (
        <ReadingRows rows={low.slice(0, SHOWN).map((i) => ({
          key: i.id, label: i.name,
          value: <ReadingBadge tone={i.qty <= 0 ? 'danger' : 'warning'}>{t('home.in_stock_of', { qty: fmt(i.qty), min: fmt(i.min) })}</ReadingBadge>,
        }))} />
      )}
    </ReadingCard>
  );
}

export function FabricNeedCard({ fabric }: { fabric: WarehouseData['fabric'] }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-fabric-need" title={t('home.fabric_need')} icon={<Scissors aria-hidden="true" />} tone="danger">
      {fabric.length === 0 ? <ReadingEmpty>{t('home.nothing_short')}</ReadingEmpty> : (
        <ReadingRows rows={fabric.slice(0, SHOWN).map((f) => ({
          key: f.fabricId, label: f.name,
          meta: t('home.fabric_short_line', { short: fmt(f.short), count: f.orders, stock: fmt(f.inStock) }),
          value: <ReadingBadge tone="danger"><ReadingNumber>-{fmt(f.short)}</ReadingNumber></ReadingBadge>,
        }))} />
      )}
    </ReadingCard>
  );
}

export function AwaitingReceiptCard({ awaiting }: { awaiting: WarehouseData['awaiting'] }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-awaiting-receipt" title={t('home.awaiting_receipt')} icon={<Truck aria-hidden="true" />}>
      {awaiting.length === 0 ? <ReadingEmpty>{t('home.nothing_awaiting')}</ReadingEmpty> : (
        <ReadingRows rows={awaiting.slice(0, SHOWN).map((p) => ({
          key: p.id, label: p.number, meta: p.supplier,
          value: p.expected ? <span className="text-sm font-bold text-content-muted">{t('home.expected', { date: dateText(p.expected) })}</span> : undefined,
        }))} />
      )}
    </ReadingCard>
  );
}

export function LastStockTakeCard({ stockTake }: { stockTake: WarehouseData['stockTake'] }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-last-stocktake" title={t('home.last_stocktake')} icon={<ClipboardCheck aria-hidden="true" />}
      hint={stockTake ? `${stockTake.reference} · ${dateText(stockTake.at)}` : undefined}
      total={stockTake?.diff.lines.length ? <>{t('home.net_cost')}: <PriceDisplay amount={stockTake.diff.netCost} /></> : undefined}>
      {!stockTake ? <ReadingEmpty>{t('home.no_stocktake')}</ReadingEmpty>
        : stockTake.diff.lines.length === 0 ? <ReadingEmpty>{t('home.no_differences')}</ReadingEmpty> : (
          <ReadingRows rows={stockTake.diff.lines.slice(0, SHOWN).map((l, i) => ({
            key: `${l.name}-${i}`, label: l.name,
            meta: <PriceDisplay amount={l.cost} />,
            value: <ReadingBadge tone={l.qty < 0 ? 'danger' : 'success'}><ReadingNumber>{`${l.qty > 0 ? '+' : ''}${fmt(l.qty)}`}</ReadingNumber></ReadingBadge>,
          }))} />
        )}
    </ReadingCard>
  );
}

export function PendingTransfersCard({ transfers }: { transfers: WarehouseData['transfers'] }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-pending-transfers" title={t('home.pending_transfers')} icon={<ArrowLeftRight aria-hidden="true" />}>
      {transfers.length === 0 ? <ReadingEmpty>{t('home.nothing_pending')}</ReadingEmpty> : (
        <ReadingRows rows={transfers.slice(0, SHOWN).map((x) => ({
          key: x.id, label: t('home.transfer_route', { from: x.from, to: x.to }),
          value: <ReadingBadge>{t(`home.transfer_status_${x.status}`, x.status)}</ReadingBadge>,
        }))} />
      )}
    </ReadingCard>
  );
}

export function RemnantsCard({ remnants }: { remnants: WarehouseData['remnants'] }) {
  const { t } = useTranslation();
  return (
    <ReadingCard testId="home-remnants" title={t('home.remnants')} icon={<PackageOpen aria-hidden="true" />}>
      {remnants.length === 0 ? <ReadingEmpty>{t('home.no_remnants')}</ReadingEmpty> : (
        <ReadingRows rows={remnants.slice(0, SHOWN).map((r) => ({ key: r.id, label: r.name, value: <ReadingNumber>{fmt(r.qty)}</ReadingNumber> }))} />
      )}
    </ReadingCard>
  );
}
