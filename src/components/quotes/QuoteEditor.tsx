import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Copy, MessageCircle, Plus, Printer, Trash2, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { DialogFrame } from '../ui/DialogFrame';
import { SmartSelect } from '../ui/SmartSelect';
import { PriceDisplay } from '../PriceDisplay';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { useShopServices } from '../orders/OrderServiceLines';
import { localizedOptions } from '../../utils/verticalLabels';
import { lengthCategoryKeyList } from '../../utils/itemUnits';
import { resolveTailoringTax, type TailoringTax } from '../../utils/tailoringOrder';
import { openWhatsApp } from '../../utils/whatsapp';
import { printHtmlContent } from '../../utils/printManager';
import { quoteHtml } from '../printing/quoteDocument';
import { depositFor, netPrice, quoteLink, quoteOptionKeys, quoteOptionLines, quoteOptionTotals, quoteWhatsAppMessage } from '../../utils/quotes';

export interface QuoteRow {
  id: string; quote_number: number; customer_id: string | null; customer_name: string; customer_phone: string | null;
  status: string; valid_until: string | null; deposit_percent: number; notes: string | null; token: string;
  chosen_option: string | null; responded_name: string | null; responded_at: string | null; response_note: string | null;
  order_id: string | null; appointment_id: string | null; created_at: string;
}
export interface QuoteLine {
  option_key: string | null; kind: 'piece' | 'service'; garment_type: string | null; item_id: string | null;
  fabric_id: string | null; fabric: string | null; name: string; quantity: number; price: number; consumed_meters: number;
  attributes: Record<string, unknown>;
  /** A quantity discount (wave 3): the price less this %. */
  discount_percent?: number;
}

const OPTION_KEYS = ['أ', 'ب', 'ج', 'د'];
const EDITABLE = new Set(['draft', 'sent', 'change_requested']);

const blankLine = (option_key: string | null): QuoteLine => ({
  option_key, kind: 'piece', garment_type: '', item_id: null, fabric_id: null, fabric: null, name: '', quantity: 1, price: 0, consumed_meters: 0, attributes: {}, discount_percent: 0,
});

/**
 * A quote (seen-open-verticals-task.md, shared item 3, wave 2 item 4): the
 * customer, its lines in every option or in one, the deposit, and what
 * happens next -- send the link on WhatsApp, book the measurement visit,
 * print it, and once the customer approves an option, turn it into an order.
 */
export function QuoteEditor({ tenantId, quote, onClose, onSaved }: {
  tenantId: string;
  quote: QuoteRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { success, handleError } = useToast();
  const { orderItemFields, vertical } = useVerticalConfig();
  // Quantity discounts: specialty clothing's bulk orders (wave 3).
  const showDiscount = vertical === 'specialty_clothing';
  const services = useShopServices(tenantId);
  const [row, setRow] = useState<QuoteRow | null>(quote);
  const [customers, setCustomers] = useState<{ id: string; name: string; phone: string | null }[]>([]);
  const [fabrics, setFabrics] = useState<{ id: string; name: string }[]>([]);
  const [tax, setTax] = useState<TailoringTax>({ enabled: false, taxType: 'exclusive', vatRatePercentage: 15 } as TailoringTax);
  const [shop, setShop] = useState<{ name: string; logo_url: string | null }>({ name: '', logo_url: null });
  const [customerId, setCustomerId] = useState(quote?.customer_id || '');
  const [validUntil, setValidUntil] = useState(quote?.valid_until || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [deposit, setDeposit] = useState(String(quote?.deposit_percent ?? 30));
  const [notes, setNotes] = useState(quote?.notes || '');
  const [lines, setLines] = useState<QuoteLine[]>(quote ? [] : [blankLine(null)]);
  const [options, setOptions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [paid, setPaid] = useState('');
  const [visitAt, setVisitAt] = useState('');

  const pieceTypes = useMemo(() => {
    const f = orderItemFields.find((x) => x.field_key === 'piece_type' || x.field_key === 'garment_type');
    return f ? localizedOptions(f, i18n.language) : [];
  }, [orderItemFields, i18n.language]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: c }, { data: f }, { data: tRow }, ls] = await Promise.all([
        supabase.from('customers').select('id, name, phone').eq('tenant_id', tenantId).order('name').limit(1000),
        supabase.from('inventory_items').select('id, name').eq('tenant_id', tenantId)
          .or(`category.eq.fabric,category_key.in.(${lengthCategoryKeyList().join(',')})`),
        supabase.from('tenants').select('*').eq('id', tenantId).maybeSingle(),
        quote ? supabase.from('quote_lines').select('*').eq('quote_id', quote.id).order('sort') : Promise.resolve({ data: null }),
      ]);
      if (!alive) return;
      setCustomers((c || []) as any);
      setFabrics((f || []) as any);
      setTax(resolveTailoringTax(tRow));
      setShop({ name: (tRow as any)?.name || '', logo_url: (tRow as any)?.logo_url || null });
      if (ls.data) {
        const got = (ls.data as any[]).map((l) => ({ ...l, quantity: Number(l.quantity), price: Number(l.price), consumed_meters: Number(l.consumed_meters), discount_percent: Number(l.discount_percent) || 0 })) as QuoteLine[];
        setLines(got.length ? got : [blankLine(null)]);
        setOptions(quoteOptionKeys(got));
      }
    })();
    return () => { alive = false; };
  }, [tenantId, quote]);

  const status = row?.status || 'draft';
  const editable = EDITABLE.has(status);
  const totals = quoteOptionTotals(lines, tax);
  const customer = customers.find((c) => c.id === customerId);
  const money = (n: number) => <PriceDisplay amount={n} />;
  const setLine = (i: number, patch: Partial<QuoteLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const valid = !!customerId && lines.length > 0 && lines.every((l) => l.name.trim() && l.quantity > 0 && l.price >= 0);

  /** Saves the quote and its lines (replacing them); returns the saved row. */
  const save = async (nextStatus?: string): Promise<QuoteRow | null> => {
    if (!valid || saving) return null;
    setSaving(true);
    try {
      const fields = {
        tenant_id: tenantId, customer_id: customerId, customer_name: customer?.name || row?.customer_name || '',
        customer_phone: customer?.phone || null, valid_until: validUntil || null,
        deposit_percent: Math.max(0, Math.min(100, Number(deposit) || 0)), notes: notes.trim() || null,
        status: nextStatus || (status === 'change_requested' ? 'draft' : status), updated_at: new Date().toISOString(),
      };
      const res = row
        ? await supabase.from('quotes').update(fields).eq('id', row.id).select('*').single()
        : await supabase.from('quotes').insert(fields).select('*').single();
      if (res.error) throw res.error;
      const saved = res.data as QuoteRow;
      const del = await supabase.from('quote_lines').delete().eq('quote_id', saved.id);
      if (del.error) throw del.error;
      const ins = await supabase.from('quote_lines').insert(lines.map((l, i) => ({
        quote_id: saved.id, tenant_id: tenantId, option_key: l.option_key, kind: l.kind,
        garment_type: l.kind === 'piece' ? (l.garment_type || l.name) : null, item_id: l.kind === 'service' ? l.item_id : null,
        fabric_id: l.fabric_id, fabric: l.fabric, name: l.name.trim(), quantity: l.quantity, price: l.price,
        consumed_meters: l.consumed_meters || 0, attributes: l.garment_type ? { ...l.attributes, piece_type: l.garment_type } : l.attributes, sort: i,
        discount_percent: Math.max(0, Math.min(100, Number(l.discount_percent) || 0)),
      })));
      if (ins.error) throw ins.error;
      setRow(saved);
      onSaved();
      return saved;
    } catch (e) { handleError(e); return null; } finally { setSaving(false); }
  };

  const link = row ? quoteLink(window.location.origin, row.token) : '';
  const send = async () => {
    const saved = await save('sent');
    if (!saved) return;
    const url = quoteLink(window.location.origin, saved.token);
    openWhatsApp({ phone: customer?.phone || saved.customer_phone, message: quoteWhatsAppMessage(t as any, shop.name, saved.quote_number, url), kind: 'customer' });
    success(t('quotes.sent'));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); success(t('quotes.link_copied')); } catch { /* the link is shown */ }
  };

  const chosenTotal = totals.find((o) => o.key === (row?.chosen_option ?? null))?.total ?? totals[0]?.total ?? 0;
  const convert = async () => {
    if (!row || saving) return;
    setSaving(true);
    try {
      const amount = paid === '' ? depositFor(chosenTotal, row.deposit_percent) : Math.max(0, Number(paid) || 0);
      const orderId = globalThis.crypto.randomUUID();
      const { error } = await supabase.rpc('convert_quote_to_order', { p_quote_id: row.id, p_operation_id: orderId, p_paid: amount });
      if (error) throw error;
      success(t('quotes.converted'));
      onSaved();
      navigate('/orders');
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  const bookVisit = async () => {
    if (!row || !visitAt || !customerId) return;
    try {
      const { data, error } = await supabase.from('appointments').insert({
        tenant_id: tenantId, customer_id: customerId, kind: 'measurement_visit', starts_at: new Date(visitAt).toISOString(),
        notes: t('quotes.visit_note', { n: row.quote_number }),
      }).select('id').single();
      if (error) throw error;
      const up = await supabase.from('quotes').update({ appointment_id: (data as any).id }).eq('id', row.id).select('*').single();
      if (up.error) throw up.error;
      setRow(up.data as QuoteRow);
      success(t('appointments.booked'));
      setVisitAt('');
    } catch (e) { handleError(e); }
  };

  const print = async () => {
    const common = lines.filter((l) => l.option_key === null).map((l) => ({ ...l, price: netPrice(l) }));
    const html = quoteHtml(t as any, {
      shopName: shop.name, logoUrl: shop.logo_url, number: row?.quote_number ?? 0, customerName: customer?.name || row?.customer_name || '',
      date: row?.created_at || new Date().toISOString(), validUntil: validUntil || null, depositPercent: Number(deposit) || 0, notes: notes || null,
      locale: i18n.language, common,
      options: totals.map((o) => ({ key: o.key, total: o.total, lines: o.key === null ? [] : quoteOptionLines(lines, o.key).filter((l) => l.option_key !== null).map((l) => ({ ...l, price: netPrice(l) })) })),
    });
    await printHtmlContent(html, { paperSize: 'A4', skipRawDevice: true, title: t('quotes.title_n', { n: row?.quote_number ?? '' }) });
  };

  const input = 'w-full h-12 px-3 rounded-xl border border-border bg-surface text-content';
  const label = 'block text-sm font-bold text-content';
  const optionChoices = [{ value: '', label: t('quotes.every_option') }, ...options.map((k) => ({ value: k, label: t('quotes.option', { key: k }) }))];

  return (
    <DialogFrame onClose={onClose} labelledBy="quote-title"
      overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
      panelClassName="bg-surface w-full max-w-3xl max-h-[94dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="quote-title" className="text-lg font-black text-content">{row ? t('quotes.title_n', { n: row.quote_number }) : t('quotes.new')}</h2>
          {row && <p className="text-sm font-bold text-content-muted mt-1">{t(`quotes.status.${status}`)}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted"><X size={20} /></button>
      </div>

      {row?.responded_at && (
        <p className="text-sm font-bold p-3 rounded-xl bg-surface-muted text-content" data-testid="quote-response">
          {t(`quotes.response.${status}`, { name: row.responded_name || '', key: row.chosen_option || '', when: new Date(row.responded_at).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) })}
          {row.response_note && <span className="block font-normal mt-1">{row.response_note}</span>}
        </p>
      )}

      <div className="grid grid-cols-1 main-640:grid-cols-3 gap-3">
        <div className="space-y-1 main-640:col-span-3">
          <span className={label}>{t('common.customer')}</span>
          <SmartSelect value={customerId} onChange={setCustomerId} disabled={!editable} label={t('common.customer')}
            className="w-full bg-surface rounded-xl" options={[{ value: '', label: t('quotes.choose_customer') }, ...customers.map((c) => ({ value: c.id, label: c.name }))]} />
        </div>
        <div className="space-y-1">
          <label htmlFor="quote-valid" className={label}>{t('quotes.valid_until')}</label>
          <input id="quote-valid" type="date" value={validUntil} disabled={!editable} onChange={(e) => setValidUntil(e.target.value)} className={input} />
        </div>
        <div className="space-y-1">
          <label htmlFor="quote-deposit" className={label}>{t('quotes.deposit_percent')}</label>
          <input id="quote-deposit" type="number" inputMode="decimal" min={0} max={100} dir="ltr" value={deposit} disabled={!editable} onChange={(e) => setDeposit(e.target.value)} className={input} />
        </div>
        <div className="space-y-1">
          <span className={label}>{t('quotes.options')}</span>
          <div className="flex flex-wrap gap-2">
            {options.map((k) => <span key={k} className="min-h-11 inline-flex items-center px-3 rounded-xl bg-brand/10 text-brand font-bold">{t('quotes.option', { key: k })}</span>)}
            {editable && options.length < OPTION_KEYS.length && (
              <button type="button" onClick={() => setOptions((o) => [...o, OPTION_KEYS[o.length]])}
                className="min-h-11 inline-flex items-center gap-1 px-3 rounded-xl border border-border text-sm font-bold text-content"><Plus size={14} aria-hidden="true" />{t('quotes.add_option')}</button>
            )}
          </div>
        </div>
      </div>

      <ul className="space-y-3" data-testid="quote-lines">
        {lines.map((l, i) => (
          <li key={i} className="grid grid-cols-2 main-720:grid-cols-6 gap-3 p-3 rounded-2xl bg-surface-muted border border-border">
            {options.length > 0 && (
              <div className="space-y-1 col-span-2 main-720:col-span-2">
                <span className={label}>{t('quotes.line_option')}</span>
                <SmartSelect value={l.option_key ?? ''} disabled={!editable} onChange={(v) => setLine(i, { option_key: v || null })} label={t('quotes.line_option')}
                  className="w-full bg-surface rounded-xl" options={optionChoices} />
              </div>
            )}
            <div className="space-y-1 col-span-2 main-720:col-span-2">
              <span className={label}>{t('quotes.line_kind')}</span>
              <div className="flex gap-2">
                {(['piece', 'service'] as const).map((k) => (
                  <button key={k} type="button" aria-pressed={l.kind === k} disabled={!editable || (k === 'service' && services.length === 0)}
                    onClick={() => setLine(i, { kind: k, item_id: null, name: '', price: 0 })}
                    className={cn('flex-1 min-h-12 rounded-xl border-2 text-sm font-bold disabled:opacity-50', l.kind === k ? 'border-brand bg-brand/10 text-brand' : 'border-border text-content bg-surface')}>
                    {t(`quotes.kind.${k}`)}
                  </button>
                ))}
              </div>
            </div>
            {l.kind === 'service' ? (
              <div className="space-y-1 col-span-2">
                <span className={label}>{t('quotes.service')}</span>
                <SmartSelect value={l.item_id || ''} disabled={!editable} label={t('quotes.service')} className="w-full bg-surface rounded-xl"
                  onChange={(id) => { const s = services.find((x) => x.id === id); if (s) setLine(i, { item_id: s.id, name: s.name, price: s.price }); }}
                  options={[{ value: '', label: t('orders.choose_service') }, ...services.map((s) => ({ value: s.id, label: s.name }))]} />
              </div>
            ) : (
              <>
                {pieceTypes.length > 0 && (
                  <div className="space-y-1 col-span-2 main-720:col-span-2">
                    <span className={label}>{t('quotes.piece_type')}</span>
                    <SmartSelect value={l.garment_type || ''} disabled={!editable} label={t('quotes.piece_type')} className="w-full bg-surface rounded-xl"
                      onChange={(v) => setLine(i, { garment_type: v, name: l.name || pieceTypes.find((p) => p.value === v)?.label || v })}
                      options={[{ value: '', label: t('orders.choose_option') }, ...pieceTypes]} />
                  </div>
                )}
                <div className="space-y-1 col-span-2 main-720:col-span-2">
                  <label htmlFor={`ql-name-${i}`} className={label}>{t('quotes.line_name')}</label>
                  <input id={`ql-name-${i}`} value={l.name} disabled={!editable} maxLength={200} onChange={(e) => setLine(i, { name: e.target.value })} className={input} />
                </div>
                <div className="space-y-1 col-span-2 main-720:col-span-2">
                  <span className={label}>{t('orders.fabric')}</span>
                  <SmartSelect value={l.fabric_id || ''} disabled={!editable} label={t('orders.fabric')} className="w-full bg-surface rounded-xl"
                    onChange={(id) => { const f = fabrics.find((x) => x.id === id); setLine(i, { fabric_id: f?.id || null, fabric: f?.name || null }); }}
                    options={[{ value: '', label: t('quotes.no_fabric') }, ...fabrics.map((f) => ({ value: f.id, label: f.name }))]} />
                </div>
                <div className="space-y-1">
                  <label htmlFor={`ql-m-${i}`} className={label}>{t('quotes.meters')}</label>
                  <input id={`ql-m-${i}`} type="number" inputMode="decimal" min={0} dir="ltr" value={l.consumed_meters || ''} disabled={!editable || !l.fabric_id}
                    onChange={(e) => setLine(i, { consumed_meters: Number(e.target.value) })} className={input} />
                </div>
              </>
            )}
            <div className="space-y-1">
              <label htmlFor={`ql-q-${i}`} className={label}>{t('orders.edit_quantity')}</label>
              <input id={`ql-q-${i}`} type="number" inputMode="numeric" min={1} dir="ltr" value={l.quantity} disabled={!editable}
                onChange={(e) => setLine(i, { quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} className={input} />
            </div>
            <div className="space-y-1">
              <label htmlFor={`ql-p-${i}`} className={label}>{t('orders.piece_price')}</label>
              <input id={`ql-p-${i}`} type="number" inputMode="decimal" min={0} dir="ltr" value={l.price} disabled={!editable}
                onChange={(e) => setLine(i, { price: Math.max(0, Number(e.target.value) || 0) })} className={input} />
            </div>
            {showDiscount && (
              <div className="space-y-1">
                <label htmlFor={`ql-d-${i}`} className={label}>{t('quotes.discount_percent')}</label>
                <input id={`ql-d-${i}`} type="number" inputMode="decimal" min={0} max={100} dir="ltr" value={l.discount_percent || ''} placeholder="0" disabled={!editable}
                  onChange={(e) => setLine(i, { discount_percent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} className={input} />
              </div>
            )}
            {editable && lines.length > 1 && (
              <div className="flex items-end">
                <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={t('common.delete')}
                  className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl text-danger hover:bg-danger/10"><Trash2 size={16} aria-hidden="true" /></button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {editable && (
        <button type="button" onClick={() => setLines((ls) => [...ls, blankLine(null)])}
          className="min-h-11 inline-flex items-center gap-1 px-4 rounded-xl border border-border text-sm font-bold text-content"><Plus size={14} aria-hidden="true" />{t('quotes.add_line')}</button>
      )}

      <div className="grid grid-cols-1 main-640:grid-cols-2 gap-3" data-testid="quote-totals">
        {totals.map((o) => (
          <div key={o.key ?? 'all'} className={cn('p-3 rounded-xl border-2', row?.chosen_option === o.key && o.key ? 'border-brand' : 'border-border')}>
            {o.key && <p className="text-sm font-bold text-content-muted">{t('quotes.option', { key: o.key })}</p>}
            <p className="font-black text-content flex justify-between gap-2"><span>{t('quotes.total')}</span>{money(o.total)}</p>
            {Number(deposit) > 0 && <p className="text-sm text-content-muted flex justify-between gap-2"><span>{t('quotes.deposit', { percent: Number(deposit) })}</span>{money(depositFor(o.total, Number(deposit)))}</p>}
          </div>
        ))}
      </div>

      <div className="space-y-1">
        <label htmlFor="quote-notes" className={label}>{t('quotes.notes')}</label>
        <textarea id="quote-notes" rows={2} maxLength={2000} value={notes} disabled={!editable} onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-border bg-surface text-content" />
      </div>

      {row && (
        <div className="p-3 rounded-xl border border-border space-y-2">
          <p className="text-sm font-bold text-content flex items-center gap-2"><CalendarClock size={16} className="text-brand" aria-hidden="true" />{t('quotes.visit')}</p>
          {row.appointment_id ? <p className="text-sm text-content-muted">{t('quotes.visit_booked')}</p> : (
            <div className="flex flex-wrap items-end gap-2">
              <input aria-label={t('appointments.when')} type="datetime-local" value={visitAt} onChange={(e) => setVisitAt(e.target.value)} className="h-12 px-3 rounded-xl border border-border bg-surface text-content" />
              <button type="button" onClick={() => void bookVisit()} disabled={!visitAt}
                className="min-h-11 px-4 rounded-xl border border-border text-sm font-bold text-content disabled:opacity-50">{t('quotes.book_visit')}</button>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
        {editable && (
          <>
            <button type="button" onClick={() => void save()} disabled={!valid || saving}
              className="min-h-11 px-5 rounded-xl border border-border font-bold text-content disabled:opacity-50">{t('quotes.save')}</button>
            <button type="button" onClick={() => void send()} disabled={!valid || saving}
              className="min-h-11 px-5 rounded-xl bg-brand text-white font-bold inline-flex items-center gap-2 disabled:opacity-50"><MessageCircle size={16} aria-hidden="true" />{t('quotes.send')}</button>
          </>
        )}
        {row && row.status !== 'draft' && (
          <button type="button" onClick={() => void copy()} className="min-h-11 px-4 rounded-xl border border-border font-bold text-content inline-flex items-center gap-2">
            <Copy size={16} aria-hidden="true" />{t('quotes.copy_link')}
          </button>
        )}
        <button type="button" onClick={() => void print()} disabled={!valid}
          className="min-h-11 px-4 rounded-xl border border-border font-bold text-content inline-flex items-center gap-2 disabled:opacity-50"><Printer size={16} aria-hidden="true" />{t('quotes.print_pdf')}</button>
      </div>

      {row && row.status !== 'draft' && <p className="text-sm text-content-muted break-all" dir="ltr" data-testid="quote-link">{link}</p>}

      {row?.status === 'approved' && (
        <div className="p-4 rounded-2xl bg-brand/5 border border-brand/20 space-y-3" data-testid="quote-convert">
          <p className="font-black text-content">{t('quotes.convert_title')}</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label htmlFor="quote-paid" className={label}>{t('quotes.deposit_paid')}</label>
              <input id="quote-paid" type="number" inputMode="decimal" min={0} dir="ltr" value={paid} placeholder={String(depositFor(chosenTotal, row.deposit_percent))}
                onChange={(e) => setPaid(e.target.value)} className="w-40 h-12 px-3 rounded-xl border border-border bg-surface text-content" />
            </div>
            <button type="button" onClick={() => void convert()} disabled={saving}
              className="min-h-12 px-5 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('quotes.convert')}</button>
          </div>
        </div>
      )}
      {row?.status === 'converted' && (
        <button type="button" onClick={() => navigate('/orders')} className="min-h-11 px-4 rounded-xl border border-border font-bold text-content">{t('quotes.open_order')}</button>
      )}
    </DialogFrame>
  );
}
