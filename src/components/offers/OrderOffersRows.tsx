import React from 'react';
import { useTranslation } from 'react-i18next';
import { offersFromSnapshot } from '../../lib/offers/invoiceOffers';

/**
 * seen-promotional-offers-task.md, phase 8: in an order's details, each
 * offer it got (from its snapshot, applied_offers) with what it took off.
 * Nothing for an order without offers, so older orders show as before.
 */
export default function OrderOffersRows({ applied, money }: { applied: unknown; money: (n: number) => React.ReactNode }) {
  const { t } = useTranslation();
  const offers = offersFromSnapshot(applied);
  if (!offers.length) return null;
  return (
    <>
      {offers.map((o, i) => (
        <div key={i} className="flex justify-between gap-2 text-sm">
          <span className="min-w-0 text-content-muted">
            {t('offers_ui.applied', { name: o.name })}
            {o.licenseNo ? <span className="block text-sm">{t('offers_ui.license', { no: o.licenseNo })}</span> : null}
          </span>
          <span className="shrink-0 font-bold text-success" dir="ltr">−{money(o.amount)}</span>
        </div>
      ))}
    </>
  );
}
