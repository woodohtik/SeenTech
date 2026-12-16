import React, { useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { TFunction, i18n } from 'i18next';
import type { Order, Tenant } from '../../types';
import { handleFirestoreError, OperationType } from '../../lib/appErrors';
import InvoiceViewModal from './InvoiceViewModal';
import { readOrderInvoice, type OrderInvoiceView } from './orderInvoice';
import { useOrderReceipt } from './useOrderReceipt';

/**
 * «الفاتورة» of an order, on the orders page and in the customer's statement: the invoice's window, or the receipt
 * and why for an order with no tax invoice yet. Moved out of Orders.tsx (openInvoiceView, the invoice's window), where
 * each render of the page made the window a new component and lost its focus.
 * seen-invoice-after-delivery-payment-task.md: `showInvoiceAfter`, the same window after a delivery or a payment.
 */
export function useOrderInvoice({ tenantId, tenant, canViewInvoice, i18n, t, money, toastError }: {
  tenantId: string;
  /** Null until the screen has read it, or when it does not: read with the invoice then. */
  tenant: Tenant | null;
  canViewInvoice: boolean;
  i18n: i18n;
  t: TFunction<'translation', undefined>;
  money: (amount: number | null | undefined) => React.JSX.Element;
  toastError: (messageOrError: unknown, description?: string | undefined) => void;
}) {
  const [view, setView] = useState<OrderInvoiceView | null>(null);
  const { showReceipt, receipt } = useOrderReceipt({ i18n, t, money, toastError, taxOn: tenant?.taxSettings?.enabled !== false });
  // The last order asked for: a slower read of the one before it opens nothing.
  const asked = useRef(0);

  // Read first, then opened: never an empty window.
  const open = async (order: Order, strict: boolean): Promise<OrderInvoiceView | null> => {
    const mine = ++asked.current;
    const found = await readOrderInvoice(order, tenantId, tenant, strict);
    if (mine !== asked.current) return null;
    setView(found);
    showReceipt(found ? null : order);
    return found;
  };

  /** From its button or the list's print: says why when it cannot. */
  const openInvoiceView = async (order: Order): Promise<OrderInvoiceView | null> => {
    if (!canViewInvoice) {
      toastError(t('orders.no_invoice_permission', 'لا تملك صلاحية عرض الفاتورة'));
      return null;
    }
    try {
      return await open(order, false);
    } catch (err) {
      handleFirestoreError(err as any, OperationType.GET, 'tax_invoices');
      return null;
    }
  };

  /**
   * By itself, after a delivery or a payment: `order` with its numbers as they are now. Without invoices.view nothing
   * opens and nothing is said; a read that fails neither: the payment stands, and the invoice opens from its button.
   */
  const showInvoiceAfter = async (order: Order): Promise<void> => {
    if (!canViewInvoice) return;
    try {
      await open(order, true);
    } catch (err) {
      console.error('[orders] the invoice after a payment was not read:', err);
    }
  };

  const closeInvoice = () => setView(null);
  const invoiceWindow = (
    <>
      <AnimatePresence>{view && <InvoiceViewModal view={view} onClose={closeInvoice} printAreaId="order-invoice-print-area" />}</AnimatePresence>
      {receipt}
    </>
  );
  return { openInvoiceView, showInvoiceAfter, isInvoiceOpen: !!view, closeInvoice, invoiceWindow };
}
