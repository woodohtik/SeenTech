import type { TFunction } from 'i18next';
import { REFUND_GUARANTEE_DAYS, RENEWAL_REFUND_DAYS } from '../../legal/refundTerms';
import { localeOf, normalizeLang } from '../../lib/direction';
import { printSubscriptionReceipt, subscriptionReceiptHtml, type SubscriptionPayment } from '../../lib/subscriptionReceipt';

/** What an invoice is printed from (saas_subscription_payments). */
export const INVOICE_COLUMNS = 'id, receipt_number, plan_name, amount, original_amount, discount_amount, payment_method, reference, period_start, period_end, created_at';

/** A way of paying no longer offered (a card, a till, cash) keeps its name on the old payments. */
export const methodLabel = (m: string | null, t: TFunction): string =>
  m === 'online' ? t('billing.payment_method_online') : m === 'card' ? t('billing.payment_method_card') : m === 'bank_transfer' ? t('billing.payment_method_bank') : m === 'cash' ? t('billing.payment_method_cash') : t('billing.payment_method_pos');

/** P5 (PLATFORM-06, question 7): a subscription invoice, not a tax invoice -- Seen is not VAT-registered. False: the browser refused the window. */
export const openInvoice = (p: SubscriptionPayment, shopName: string, lang: string, t: TFunction): boolean =>
  printSubscriptionReceipt(subscriptionReceiptHtml(p, {
    shopName, locale: localeOf(), lang: normalizeLang(lang), base: window.location.origin, methodLabel: methodLabel(p.payment_method, t),
    refund: t('billing.receipt.refund_summary', { days: REFUND_GUARANTEE_DAYS, renewalDays: RENEWAL_REFUND_DAYS }),
  }));
