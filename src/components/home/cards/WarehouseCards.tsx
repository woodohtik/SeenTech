import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeftRight, ClipboardCheck, PackageOpen, Scissors, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HomeEmpty, HomeSection } from './HomeSection';
import { PriceDisplay } from '../../PriceDisplay';
import { dateText } from '../../../lib/dateText';
import type { WarehouseData } from '../useWarehouseData';

/** The warehouse keeper's cards (seen-reports-by-role-study.md, section 3.7), one component each. */

const SHOWN = 8;
const row = 'flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border border-border';
const fmt = (n: number) => String(Math.round(n * 100) / 100);

export function LowStockCard({ low }: { low: WarehouseData['low'] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-low-stock" title={t('home.low_stock')} icon={<AlertTriangle size={18} className="text-warning" aria-hidden="true" />}
      action={low.length ? <Link to="/inventory?filter=low_stock" className="text-sm font-bold text-brand underline min-h-11 inline-flex items-center">{t('home.open_inventory')} ({low.length})</Link> : undefined}>
      {low.length === 0 ? <HomeEmpty>{t('home.nothing_low')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {low.slice(0, SHOWN).map((i) => (
            <li key={i.id} className={row}>
              <span className="font-bold text-content">{i.name}</span>
              <span className="ms-auto text-sm font-bold text-warning">{t('home.in_stock_of', { qty: fmt(i.qty), min: fmt(i.min) })}</span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

export function FabricNeedCard({ fabric }: { fabric: WarehouseData['fabric'] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-fabric-need" title={t('home.fabric_need')} icon={<Scissors size={18} className="text-danger" aria-hidden="true" />}>
      {fabric.length === 0 ? <HomeEmpty>{t('home.nothing_short')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {fabric.slice(0, SHOWN).map((f) => (
            <li key={f.fabricId} className={row}>
              <span className="font-bold text-content">{f.name}</span>
              <span className="ms-auto text-sm font-bold text-danger">{t('home.fabric_short_line', { short: fmt(f.short), count: f.orders, stock: fmt(f.inStock) })}</span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

export function AwaitingReceiptCard({ awaiting }: { awaiting: WarehouseData['awaiting'] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-awaiting-receipt" title={t('home.awaiting_receipt')} icon={<Truck size={18} className="text-brand" aria-hidden="true" />}>
      {awaiting.length === 0 ? <HomeEmpty>{t('home.nothing_awaiting')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {awaiting.slice(0, SHOWN).map((p) => (
            <li key={p.id} className={row}>
              <span className="font-bold text-content">{p.number}</span>
              <span className="text-content-muted">{p.supplier}</span>
              {p.expected && <span className="ms-auto text-sm font-bold text-content-muted">{t('home.expected', { date: dateText(p.expected) })}</span>}
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

export function LastStockTakeCard({ stockTake }: { stockTake: WarehouseData['stockTake'] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-last-stocktake" title={t('home.last_stocktake')} icon={<ClipboardCheck size={18} className="text-brand" aria-hidden="true" />}
      action={stockTake?.diff.lines.length ? <span className="font-black text-content">{t('home.net_cost')}: <PriceDisplay amount={stockTake.diff.netCost} /></span> : undefined}>
      {!stockTake ? <HomeEmpty>{t('home.no_stocktake')}</HomeEmpty> : (
        <>
          <p className="text-sm font-bold text-content-muted">{stockTake.reference} · {dateText(stockTake.at)}</p>
          {stockTake.diff.lines.length === 0 ? <HomeEmpty>{t('home.no_differences')}</HomeEmpty> : (
            <ul className="space-y-1.5">
              {stockTake.diff.lines.slice(0, SHOWN).map((l, i) => (
                <li key={`${l.name}-${i}`} className={row}>
                  <span className="font-bold text-content">{l.name}</span>
                  <span className={`font-black tabular-nums ${l.qty < 0 ? 'text-danger' : 'text-success'}`} dir="ltr">{l.qty > 0 ? '+' : ''}{fmt(l.qty)}</span>
                  <span className="ms-auto text-sm font-bold"><PriceDisplay amount={l.cost} /></span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </HomeSection>
  );
}

export function PendingTransfersCard({ transfers }: { transfers: WarehouseData['transfers'] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-pending-transfers" title={t('home.pending_transfers')} icon={<ArrowLeftRight size={18} className="text-brand" aria-hidden="true" />}>
      {transfers.length === 0 ? <HomeEmpty>{t('home.nothing_pending')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {transfers.slice(0, SHOWN).map((x) => (
            <li key={x.id} className={row}>
              <span className="font-bold text-content">{t('home.transfer_route', { from: x.from, to: x.to })}</span>
              <span className="ms-auto text-sm font-bold text-content-muted">{t(`home.transfer_status_${x.status}`, x.status)}</span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}

export function RemnantsCard({ remnants }: { remnants: WarehouseData['remnants'] }) {
  const { t } = useTranslation();
  return (
    <HomeSection testId="home-remnants" title={t('home.remnants')} icon={<PackageOpen size={18} className="text-brand" aria-hidden="true" />}>
      {remnants.length === 0 ? <HomeEmpty>{t('home.no_remnants')}</HomeEmpty> : (
        <ul className="space-y-1.5">
          {remnants.slice(0, SHOWN).map((r) => (
            <li key={r.id} className={row}>
              <span className="font-bold text-content">{r.name}</span>
              <span className="ms-auto font-black tabular-nums text-content">{fmt(r.qty)}</span>
            </li>
          ))}
        </ul>
      )}
    </HomeSection>
  );
}
