import React, { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { TFunction, i18n } from 'i18next';
import type { JSX } from 'react';
import type { Order } from '../../types';
import OrderSummaryFallback from './OrderSummaryFallback';

/**
 * «الفاتورة» in the orders list for an order with no tax invoice yet (seen-order-invoice-partial-payment-task.md,
 * phase 3): the order's receipt with the line why, in place of the small «تصدر الفاتورة عند السداد». The same
 * window as the order's details. Each press shows the order pressed: the window holds that order only.
 */
export function useOrderReceipt({ i18n, t, money, toastError, taxOn }: {
  i18n: i18n;
  t: TFunction<'translation', undefined>;
  money: (amount: number | null | undefined) => JSX.Element;
  toastError: (messageOrError: unknown, description?: string | undefined) => void;
  taxOn: boolean;
}) {
  const [order, setOrder] = useState<Order | null>(null);
  const close: React.Dispatch<React.SetStateAction<boolean>> = (next) => {
    if (!(typeof next === 'function' ? next(true) : next)) setOrder(null);
  };
  const receipt = (
    <AnimatePresence>
      {order && (
        <OrderSummaryFallback key={order.id} i18n={i18n} t={t} setShowOrderSummaryFallback={close} order={order} money={money}
          canIssueInvoice={false} isIssuingInvoice={false} handleIssueInvoice={async () => {}} toastError={toastError} taxOn={taxOn} />
      )}
    </AnimatePresence>
  );
  return { showReceipt: setOrder, receipt };
}
