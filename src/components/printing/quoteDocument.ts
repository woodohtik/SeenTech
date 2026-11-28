import { escapeHtml } from '../../utils/printManager';

/**
 * A quote as it prints (PDF through the print dialog; seen-open-verticals-task.md,
 * shared item 3): the shop's name and logo, the number, the customer, the
 * dates, the lines every option has, each option with its lines and total,
 * the deposit and the notes.
 */
interface PrintLine { name: string; quantity: number; price: number }
export interface QuotePrintData {
  shopName: string;
  logoUrl: string | null;
  number: number;
  customerName: string;
  date: string;
  validUntil: string | null;
  depositPercent: number;
  notes: string | null;
  locale: string;
  common: readonly PrintLine[];
  options: readonly { key: string | null; lines: readonly PrintLine[]; total: number }[];
}

export function quoteHtml(t: (key: string, opts?: Record<string, unknown>) => string, d: QuotePrintData): string {
  const money = (n: number) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const day = (s: string) => new Date(s).toLocaleDateString(d.locale);
  const rows = (lines: readonly PrintLine[]) => lines.map((l) =>
    `<tr><td>${escapeHtml(l.name)}</td><td style="text-align:center">${escapeHtml(l.quantity)}</td><td style="text-align:end">${money(l.price)}</td><td style="text-align:end">${money(l.price * l.quantity)}</td></tr>`).join('');
  const head = `<thead><tr><th style="text-align:start">${escapeHtml(t('quotes.print.item'))}</th><th>${escapeHtml(t('quotes.print.qty'))}</th><th style="text-align:end">${escapeHtml(t('quotes.print.price'))}</th><th style="text-align:end">${escapeHtml(t('quotes.print.amount'))}</th></tr></thead>`;
  const table = (lines: readonly PrintLine[]) => `<table style="width:100%;border-collapse:collapse;margin:2mm 0" border="1" cellpadding="5">${head}<tbody>${rows(lines)}</tbody></table>`;
  const withOptions = d.options.some((o) => o.key !== null);
  return `<div style="font-family:system-ui,'Segoe UI',Tahoma,sans-serif;color:#000;padding:4mm">
<div style="display:flex;align-items:center;gap:4mm;margin-bottom:4mm">${d.logoUrl ? `<img src="${escapeHtml(d.logoUrl)}" alt="" style="width:18mm;height:18mm;object-fit:contain" />` : ''}
<div><h1 style="font-size:16pt;margin:0">${escapeHtml(d.shopName)}</h1><p style="margin:0">${escapeHtml(t('quotes.print.number', { n: d.number }))}</p></div></div>
<p style="margin:0 0 1mm">${escapeHtml(t('quotes.print.customer', { name: d.customerName }))}</p>
<p style="margin:0 0 3mm">${escapeHtml(t('quotes.print.date', { date: day(d.date) }))}${d.validUntil ? ` — ${escapeHtml(t('quotes.print.valid_until', { date: day(d.validUntil) }))}` : ''}</p>
${d.common.length ? `${withOptions ? `<h2 style="font-size:12pt;margin:3mm 0 1mm">${escapeHtml(t('quotes.print.in_every_option'))}</h2>` : ''}${table(d.common)}` : ''}
${d.options.map((o) => `${withOptions ? `<h2 style="font-size:12pt;margin:4mm 0 1mm">${escapeHtml(t('quotes.print.option', { key: o.key }))}</h2>` : ''}${o.lines.length ? table(o.lines) : ''}
<p style="margin:1mm 0;font-weight:800">${escapeHtml(t('quotes.print.total'))}: ${money(o.total)}${d.depositPercent > 0 ? ` — ${escapeHtml(t('quotes.print.deposit', { percent: d.depositPercent }))}: ${money(o.total * d.depositPercent / 100)}` : ''}</p>`).join('')}
${d.notes ? `<p style="margin-top:4mm">${escapeHtml(d.notes)}</p>` : ''}
</div>`;
}
