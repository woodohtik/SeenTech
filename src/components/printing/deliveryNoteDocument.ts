import { escapeHtml } from '../../utils/printManager';

/**
 * A partial delivery note (seen-open-verticals-task.md, wave 3, item 6):
 * the shop, the order, the note's number and date, who received it, and each
 * line and size with what was delivered and what is left.
 */
export interface DeliveryNoteData {
  shopName: string;
  orderNumber: number | string;
  customerName: string;
  number: number;
  deliveredAt: string;
  receivedBy: string;
  note: string | null;
  locale: string;
  lines: readonly { name: string; size: string | null; qty: number; left: number }[];
}

export function deliveryNoteHtml(t: (key: string, opts?: Record<string, unknown>) => string, d: DeliveryNoteData): string {
  const rows = d.lines.map((l) =>
    `<tr><td>${escapeHtml(l.name)}</td><td dir="ltr">${escapeHtml(l.size || '—')}</td><td style="text-align:center">${escapeHtml(l.qty)}</td><td style="text-align:center">${escapeHtml(l.left)}</td></tr>`).join('');
  return `<div style="font-family:system-ui,'Segoe UI',Tahoma,sans-serif;color:#000;padding:4mm">
<h1 style="font-size:16pt;margin:0 0 2mm">${escapeHtml(d.shopName)}</h1>
<h2 style="font-size:13pt;margin:0 0 3mm">${escapeHtml(t('orders.deliveries.print_title', { number: d.number, order: d.orderNumber }))}</h2>
<p style="margin:0 0 1mm">${escapeHtml(t('orders.receipt.customer', { name: d.customerName }))}</p>
<p style="margin:0 0 3mm">${escapeHtml(t('orders.deliveries.print_received', { name: d.receivedBy, when: new Date(d.deliveredAt).toLocaleString(d.locale, { dateStyle: 'medium', timeStyle: 'short' }) }))}</p>
<table style="width:100%;border-collapse:collapse" border="1" cellpadding="6">
<thead><tr><th style="text-align:start">${escapeHtml(t('orders.receipt.item'))}</th><th>${escapeHtml(t('orders.deliveries.size'))}</th><th>${escapeHtml(t('orders.deliveries.delivered'))}</th><th>${escapeHtml(t('orders.deliveries.left'))}</th></tr></thead>
<tbody>${rows}</tbody></table>
${d.note ? `<p style="margin-top:3mm">${escapeHtml(d.note)}</p>` : ''}
<p style="margin-top:12mm">${escapeHtml(t('orders.deliveries.print_sign'))} ____________________</p>
</div>`;
}
