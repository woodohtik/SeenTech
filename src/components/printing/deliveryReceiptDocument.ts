import { escapeHtml } from '../../utils/printManager';

/**
 * The signed delivery receipt (seen-open-verticals-task.md, wave 2, item 7):
 * the shop, the order, what was delivered, who received it, when, and the
 * customer's signature. A print document: its body goes to the print manager.
 */
export interface DeliveryReceiptData {
  shopName: string;
  orderNumber: number | string;
  customerName: string;
  lines: readonly { name: string; quantity: number }[];
  signedBy: string;
  signedAt: string;
  /** A signed link to the signature image. */
  signatureUrl: string;
  locale: string;
}

export function deliveryReceiptHtml(t: (key: string, opts?: Record<string, unknown>) => string, d: DeliveryReceiptData): string {
  const when = new Date(d.signedAt).toLocaleString(d.locale, { dateStyle: 'medium', timeStyle: 'short' });
  const rows = d.lines.map((l) => `<tr><td>${escapeHtml(l.name)}</td><td style="text-align:center">${escapeHtml(l.quantity)}</td></tr>`).join('');
  return `<div style="font-family:system-ui,'Segoe UI',Tahoma,sans-serif;color:#000;padding:4mm">
<h1 style="font-size:16pt;margin:0 0 2mm">${escapeHtml(d.shopName)}</h1>
<h2 style="font-size:13pt;margin:0 0 4mm">${escapeHtml(t('orders.receipt.title'))}</h2>
<p style="margin:0 0 1mm">${escapeHtml(t('orders.receipt.order_no', { n: d.orderNumber }))}</p>
<p style="margin:0 0 4mm">${escapeHtml(t('orders.receipt.customer', { name: d.customerName }))}</p>
<table style="width:100%;border-collapse:collapse;margin-bottom:4mm" border="1" cellpadding="6">
<thead><tr><th style="text-align:start">${escapeHtml(t('orders.receipt.item'))}</th><th>${escapeHtml(t('orders.receipt.quantity'))}</th></tr></thead>
<tbody>${rows}</tbody></table>
<p style="margin:0 0 2mm">${escapeHtml(t('orders.receipt.statement'))}</p>
<p style="margin:0 0 2mm">${escapeHtml(t('orders.receipt.signed_by', { name: d.signedBy, when }))}</p>
<img src="${escapeHtml(d.signatureUrl)}" alt="" style="max-width:70mm;max-height:35mm;border-bottom:1px solid #000" />
</div>`;
}
