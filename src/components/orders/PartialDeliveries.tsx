import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PackageCheck, Printer, X } from 'lucide-react';
import { DialogFrame } from '../ui/DialogFrame';
import { NumberField } from '../ui/NumberField';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { printHtmlContent } from '../../utils/printManager';
import { deliveryNoteHtml } from '../printing/deliveryNoteDocument';
import { dateText } from '../../lib/dateText';

interface Cell { line_id: string; size: string | null; qty: number }
interface Delivery { id: string; number: number; delivered_at: string; received_by: string; note: string | null; lines: Cell[] }

const cellKey = (c: { line_id: string; size: string | null }) => `${c.line_id}|${c.size ?? ''}`;

/**
 * Partial deliveries (seen-open-verticals-task.md, wave 3, item 6) in a
 * specialty order's details: what is left of each line and size, the
 * delivery notes so far, and a new note -- never more than what is left
 * (record_partial_delivery). Each note prints.
 */
export function PartialDeliveries({ order, shopName, canDeliver, openNow, onRecorded, onDismiss }: {
  order: any; shopName: string; canDeliver: boolean;
  /** Round 5 M2: opened from the status menu's «تسليم جزئي», then told when a note is saved or the window closed. */
  openNow?: boolean; onRecorded?: () => void; onDismiss?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { success, handleError } = useToast();
  const [remaining, setRemaining] = useState<Cell[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [receiver, setReceiver] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const names: Record<string, string> = Object.fromEntries((order.items || []).map((i: any) => [i.id, i.name || i.garmentType || '']));

  const load = useCallback(async () => {
    const [r, d] = await Promise.all([
      supabase.rpc('order_delivery_remaining', { p_order_id: order.id }),
      supabase.from('order_deliveries').select('id, number, delivered_at, received_by, note, lines').eq('order_id', order.id).order('number'),
    ]);
    if (!r.error) setRemaining((r.data || []) as Cell[]);
    if (!d.error) setDeliveries((d.data || []) as Delivery[]);
  }, [order.id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (openNow && canDeliver) { setOpen(true); setReceiver((r) => r || order.customerName || ''); } }, [openNow, canDeliver, order.customerName]);
  const close = () => { setOpen(false); onDismiss?.(); };

  const left = remaining.reduce((s: number, c) => s + c.qty, 0);
  const lines = remaining.map((c) => ({ ...c, qty: Math.max(0, Math.floor(Number(draft[cellKey(c)]) || 0)) })).filter((c) => c.qty > 0);
  const over = remaining.some((c) => (Number(draft[cellKey(c)]) || 0) > c.qty);

  const save = async () => {
    if (saving || !lines.length || over || receiver.trim().length < 2) return;
    setSaving(true);
    try {
      const { error } = await supabase.rpc('record_partial_delivery', { p_order_id: order.id, p_lines: lines, p_received_by: receiver.trim(), p_note: note.trim() || null });
      if (error) throw error;
      success(t('orders.deliveries.saved'));
      setOpen(false); setDraft({}); setNote('');
      onRecorded?.();
      await load();
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  const print = async (d: Delivery) => {
    const leftOf = (c: Cell) => remaining.find((x) => cellKey(x) === cellKey(c))?.qty ?? 0;
    const html = deliveryNoteHtml(t as any, {
      shopName, orderNumber: order.orderNumber ?? order.order_number ?? '', customerName: order.customerName || '', number: d.number,
      deliveredAt: d.delivered_at, receivedBy: d.received_by, note: d.note, locale: i18n.language,
      lines: d.lines.map((c) => ({ name: names[c.line_id] || '', size: c.size, qty: c.qty, left: leftOf(c) })),
    });
    await printHtmlContent(html, { paperSize: 'A5', skipRawDevice: true, title: t('orders.deliveries.title') });
  };

  return (
    <section className="p-6 rounded-3xl border-2 border-border bg-surface space-y-3" data-testid="partial-deliveries">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-black text-content flex items-center gap-2"><PackageCheck size={18} className="text-brand" aria-hidden="true" />{t('orders.deliveries.title')}</h3>
        {canDeliver && left > 0 && (
          <button type="button" onClick={() => { setOpen(true); setReceiver((r) => r || order.customerName || ''); }}
            className="min-h-11 px-4 rounded-xl bg-brand text-white text-sm font-bold">{t('orders.deliveries.new')}</button>
        )}
      </div>
      <p className="text-sm font-bold text-content" data-testid="deliveries-left">
        {left > 0 ? t('orders.deliveries.left_total', { count: left }) : t('orders.deliveries.all_delivered')}
      </p>
      {left > 0 && (
        <ul className="flex flex-wrap gap-2">
          {remaining.filter((c) => c.qty > 0).map((c) => (
            <li key={cellKey(c)} className="text-sm font-bold px-3 py-1 rounded-full bg-surface-muted text-content">
              {names[c.line_id]}{c.size ? <bdi dir="ltr"> {c.size}</bdi> : null}: {c.qty}
            </li>
          ))}
        </ul>
      )}
      {deliveries.length > 0 && (
        <ul className="space-y-2">
          {deliveries.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-12 px-4 py-2 rounded-xl border border-border">
              <span className="font-black text-content">#{d.number}</span>
              <span className="text-sm text-content">{t('orders.deliveries.row', { name: d.received_by, count: d.lines.reduce((s: number, c) => s + c.qty, 0) })}</span>
              <span className="text-sm text-content-muted">{dateText(d.delivered_at)}</span>
              <button type="button" onClick={() => void print(d)} aria-label={t('orders.deliveries.print')}
                className="ms-auto min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl text-content hover:bg-surface-muted"><Printer size={16} aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <DialogFrame onClose={close} labelledBy="delivery-title"
          overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
          panelClassName="bg-surface w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2 id="delivery-title" className="text-lg font-black text-content">{t('orders.deliveries.new')}</h2>
            <button type="button" onClick={close} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted"><X size={20} /></button>
          </div>
          <button type="button" onClick={() => setDraft(Object.fromEntries(remaining.map((c) => [cellKey(c), String(c.qty)])))}
            className="min-h-11 px-4 rounded-xl border border-border text-sm font-bold text-content">{t('orders.deliveries.all_left')}</button>
          <ul className="space-y-2">
            {remaining.filter((c) => c.qty > 0).map((c) => (
              <li key={cellKey(c)} className="flex items-center gap-3 min-h-12 px-4 rounded-xl border border-border">
                <label htmlFor={`dl-${cellKey(c)}`} className="flex-1 min-w-0 text-sm font-bold text-content truncate">
                  {names[c.line_id]}{c.size ? <bdi dir="ltr"> {c.size}</bdi> : null}
                  <span className="text-content-muted font-normal"> · {t('orders.deliveries.of_left', { count: c.qty })}</span>
                </label>
                <NumberField id={`dl-${cellKey(c)}`} kind="integer" value={draft[cellKey(c)] ? Number(draft[cellKey(c)]) : null}
                  onValueChange={(n) => setDraft((s) => ({ ...s, [cellKey(c)]: n === null ? '' : String(n) }))}
                  aria-invalid={(Number(draft[cellKey(c)]) || 0) > c.qty}
                  className="w-20 h-10 px-2 rounded-lg border border-border bg-surface text-center font-bold text-content tabular-nums aria-[invalid=true]:border-danger" />
              </li>
            ))}
          </ul>
          {over && <p className="text-sm font-bold text-danger">{t('orders.deliveries.over')}</p>}
          <div className="space-y-1">
            <label htmlFor="dl-receiver" className="block text-sm font-bold text-content">{t('orders.receipt.receiver')}</label>
            <input id="dl-receiver" value={receiver} maxLength={120} onChange={(e) => setReceiver(e.target.value)} className="w-full h-12 px-3 rounded-xl border border-border bg-surface text-content" />
          </div>
          <div className="space-y-1">
            <label htmlFor="dl-note" className="block text-sm font-bold text-content">{t('quotes.notes')}</label>
            <input id="dl-note" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className="w-full h-12 px-3 rounded-xl border border-border bg-surface text-content" />
          </div>
          <button type="button" onClick={() => void save()} disabled={saving || !lines.length || over || receiver.trim().length < 2}
            className="w-full min-h-12 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('orders.deliveries.save', { count: lines.reduce((s: number, c) => s + c.qty, 0) })}</button>
        </DialogFrame>
      )}
    </section>
  );
}
