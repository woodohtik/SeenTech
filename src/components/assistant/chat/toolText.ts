/**
 * Salem's data as a message, not a card (seen-salem-chat-round2-task.md, item 10 and phase 1-b): every tool's
 * result becomes lines -- the name or label in bold, the details under it, an empty line between items.
 * The numbers come from the tool's result, never from Salem's words. The same fields, words and dates the
 * cards showed (ai.field.*, common.status_*, relativeDay, rangeScope).
 */
import type { TFunction } from 'i18next';
import { rangeScope, relativeDay, type RelativeDay } from '../formatters';
import { TOOLS } from '../catalog';

/** A piece of a line: words, or an amount shown with the riyal sign (never split over two lines). */
export type Seg = string | { money: number };
export interface Line { strong?: Seg[]; text?: Seg[] }
/** One tool's part of the message: an optional bold title (in «ملخص اليوم»), its items, or one sentence. */
export interface ToolSection { name: string; title?: string; blocks: Line[][]; empty?: string }

export const SHOWN_ITEMS = 5;

export interface ToolTextContext { t: TFunction; locale: string; unitLabel?: (unit: string) => string }

export function formatAmount(value: unknown): string {
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value) || 0);
}

const money = (amount: unknown): Seg => ({ money: Number(amount) || 0 });

export function toolSections(name: string, result: any, ctx: ToolTextContext): ToolSection[] {
  const { t, locale } = ctx;
  if (!result) return [];
  if (name === 'getTodaySummary') {
    return (result.parts || []).flatMap((p: any) => toolSections(p.name, p.result, ctx).map((s) => ({ ...s, title: TOOLS[p.name] ? t(TOOLS[p.name].titleKey) : undefined })));
  }
  if (result.denied) return [{ name, blocks: [], empty: result.message || t('ai.denied_default') }];

  const dayText = (day: RelativeDay | null) => (!day ? '' : 'text' in day ? day.text : t(`ai.day.${day.kind}`));
  const scopeText = (start: unknown, end: unknown): string | undefined => {
    const scope = rangeScope(start, end, locale);
    if (!scope) return undefined;
    if (scope.kind === 'range') return t('ai.day.range', { from: scope.from, to: scope.to });
    return scope.day.kind === 'date' ? scope.date : t('ai.day.day_with_date', { day: dayText(scope.day), date: scope.date });
  };
  const join = (...parts: Array<string | false | undefined | null>) => parts.filter(Boolean).join(' · ');
  const list = (rows: any[], empty: string, item: (row: any, i: number) => Line[]): ToolSection =>
    (rows.length === 0 ? { name, blocks: [], empty } : { name, blocks: rows.map(item) });
  const label = (key: string, value: Seg): Line => ({ strong: [`${t(key)}:`], text: [value] });

  switch (name) {
    case 'getSalesSummary':
    case 'getRevenueReport':
    case 'getDailyClosingReport': {
      const scope = scopeText(result.appliedStartDate ?? result.startDate ?? result.date, result.appliedEndDate ?? result.endDate ?? result.date);
      const lines: Line[] = [
        ...(scope ? [{ text: [scope] }] : []),
        label('ai.field.total_sales', money(result.totalSales)),
        label('ai.field.collected', money(result.totalRevenueCollected)),
        ...(result.totalTax !== undefined ? [label('ai.field.tax', money(result.totalTax))] : []),
        ...(result.totalDiscount !== undefined ? [label('ai.field.discount', money(result.totalDiscount))] : []),
        ...(typeof result.invoiceCount === 'number' ? [{ text: [t('ai.field.invoice_count', { count: result.invoiceCount })] }] : []),
      ];
      return [{ name, blocks: [lines] }];
    }
    case 'searchInvoices':
      return [list(result.invoices || [], t('ai.card_no_results'), (inv) => [
        { strong: [inv.customer_name || ''], text: [`، ${t('ai.field.invoice_line', { number: inv.order_number })}`] },
        { text: [money(inv.total_amount), ...(dayText(relativeDay(inv.order_date, locale)) ? [` · ${dayText(relativeDay(inv.order_date, locale))}`] : [])] },
      ])];
    case 'getTopSellingItems':
      return [list(result.items || [], t('ai.card_no_sales_data'), (it) => [
        { strong: [it.name || ''] },
        { text: [`${t('ai.field.sold_quantity')}: ${formatAmount(it.total_quantity)}`] },
      ])];
    case 'getLowStockAlerts':
      return [list(result.items || [], t('ai.card_no_low_stock'), (it) => [
        { strong: [it.name || ''] },
        { text: [join(t(Number(it.current_quantity) <= 0 ? 'ai.field.out_word' : 'ai.field.low_word'),
          t('ai.field.stock_now_and_min', { current: formatAmount(it.current_quantity), min: formatAmount(it.min_threshold) }))] },
      ])];
    case 'getInventoryStatus':
      return [list(result.found ? result.items || [] : [], t('ai.card_item_not_found'), (it) => {
        const unit = ctx.unitLabel?.(it.unit) || it.unit || '';
        return [{ strong: [it.name || ''] }, { text: [`${formatAmount(it.currentQuantity)} ${unit}`.trim(), ' · ', money(it.pricePerUnit)] }];
      })];
    case 'getCustomerHistory': {
      const rows = (result.found ? result.customers || [] : []).flatMap((c: any) => ((c.orders || []).length === 0
        ? [{ c, o: null }] : (c.orders as any[]).map((o) => ({ c, o }))));
      return [list(rows, t('ai.card_customer_not_found'), ({ c, o }) => (o
        ? [
          { strong: [c.name || ''], text: [`، ${t('ai.field.order_line', { number: o.order_number })}`] },
          { text: [money(o.total_amount), ...(dayText(relativeDay(o.order_date, locale)) ? [` · ${dayText(relativeDay(o.order_date, locale))}`] : [])] },
        ]
        : [{ strong: [c.name || ''] }, { text: [join(c.phone, t('ai.field.no_orders_yet'))] }]))];
    }
    case 'getPendingOrders':
      return [list(result.orders || [], t('ai.card_no_pending_orders'), (o) => {
        const remaining = Number(o.remaining_amount) || 0;
        const due = dayText(relativeDay(o.delivery_date, locale));
        const status = o.status ? t(`common.status_${o.status}`, { defaultValue: String(o.status) }) : '';
        return [
          { strong: [o.customer_name || ''], text: [`، ${t('ai.field.order_line', { number: o.order_number })}`] },
          { text: [join(due && t('ai.field.due', { day: due }), status, remaining > 0 && t('ai.field.remaining', { amount: formatAmount(remaining) }))] },
        ];
      })];
    case 'getSupplierBalance':
      return [list(result.found ? result.suppliers || [] : [], t('ai.card_supplier_not_found'), (s) => [
        { strong: [s.name || ''] },
        { text: [`${t('ai.field.balance_owed')}: `, money(s.balanceOwed),
          ...(s.pendingPurchaseOrders > 0 ? [` · ${t('ai.card_pending_pos', { count: s.pendingPurchaseOrders })}`] : [])] },
      ])];
    case 'comparePeriods': {
      if (!result.periodA || !result.periodB) return [];
      const change = Number(result.changeAmount) || 0;
      const direction = change > 0 ? 'up' : change < 0 ? 'down' : 'none';
      const percent = result.changePercent === null || result.changePercent === undefined ? '' : ` ${Math.abs(Number(result.changePercent))}%`;
      return [{ name, blocks: [[
        { strong: [`${scopeText(result.periodA.startDate, result.periodA.endDate) || t('ai.field.period_current')}:`], text: [money(result.periodA.totalSales)] },
        { strong: [`${scopeText(result.periodB.startDate, result.periodB.endDate) || t('ai.field.period_previous')}:`], text: [money(result.periodB.totalSales)] },
        { text: [`${t(`ai.field.change_${direction}`)}${percent}`, ...(direction !== 'none' ? [' · ', money(Math.abs(change))] : [])] },
      ]] }];
    }
    case 'getCustomerStats': {
      const scope = scopeText(result.appliedStartDate, result.appliedEndDate);
      return [{ name, blocks: [[
        ...(scope ? [{ text: [scope] }] : []),
        label('ai.field.total_customers', formatAmount(result.totalCustomers)),
        ...(typeof result.newCustomersInPeriod === 'number' ? [label('ai.field.new_customers', formatAmount(result.newCustomersInPeriod))] : []),
      ]] }];
    }
    default:
      return [];
  }
}

/** «نعمان، طلب 151»: no space before the comma that follows the bold name. */
export const startsWithComma = (text: Seg[]) => typeof text[0] === 'string' && text[0].startsWith('،');

/** The lines as plain text: for copying, quoting, searching and the conversations list. */
export function sectionsToPlainText(sections: ToolSection[], t: TFunction): string {
  const seg = (s: Seg) => (typeof s === 'string' ? s : t('ai.field.riyal', { amount: formatAmount(s.money) }));
  const line = (l: Line) => [...(l.strong || []), ...(l.strong && l.text && !startsWithComma(l.text) ? [' '] : []), ...(l.text || [])].map(seg).join('');
  return sections.map((s) => [
    ...(s.title ? [s.title] : []),
    ...(s.empty ? [s.empty] : s.blocks.map((b) => b.map(line).join('\n'))),
  ].join('\n\n')).join('\n\n');
}
