import { useTranslation } from 'react-i18next';
import type { Order } from '../../types';
import { useToast } from '../../contexts/ToastContext';
import type { PaymentPart } from '../../utils/splitPayment';
import { PriceDisplay } from '../PriceDisplay';
import { mapOrderRow } from '../orders/mapOrderRow';
import { applyPayment } from '../orders/orderPaymentPatch';
import { useOrderInvoice } from '../orders/useOrderInvoice';

/**
 * The invoice of the order just paid in the customer's statement, opened by itself over it
 * (seen-invoice-after-delivery-payment-task.md). The statement's orders are rows with a few names changed: read here
 * as the orders page reads them (the pieces are in the row's notes), then given the server's new numbers.
 */
export function useStatementInvoice(tenantId: string, canViewInvoice: boolean) {
  const { t, i18n } = useTranslation();
  const { error: toastError } = useToast();
  const { showInvoiceAfter, invoiceWindow } = useOrderInvoice({
    tenantId, tenant: null, canViewInvoice, i18n, t, toastError, money: (amount) => <PriceDisplay amount={amount as number} />,
  });
  const showPaidInvoice = (order: Order, result: { paid_amount: number | string; remaining_amount: number | string }, parts: PaymentPart[]) =>
    void showInvoiceAfter(applyPayment(mapOrderRow(order), order.id, Number(result.paid_amount), Number(result.remaining_amount), parts)!);
  return { showPaidInvoice, invoiceWindow };
}
