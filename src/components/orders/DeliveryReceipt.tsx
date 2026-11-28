import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileSignature, Printer, X } from 'lucide-react';
import { DialogFrame } from '../ui/DialogFrame';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { getOrderImageUrls, uploadOrderImage } from '../../lib/orderImages';
import { printHtmlContent } from '../../utils/printManager';
import { deliveryReceiptHtml } from '../printing/deliveryReceiptDocument';

/** A finger (or mouse) signature on a canvas, as a JPEG on white. */
function SignaturePad({ onChange }: { onChange: (blank: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111';
  }, []);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  return (
    <canvas ref={ref} data-testid="signature-pad"
      className="w-full h-44 rounded-xl border-2 border-dashed border-border bg-white touch-none cursor-crosshair"
      onPointerDown={(e) => {
        const ctx = e.currentTarget.getContext('2d');
        if (!ctx) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drawing.current = true;
        const [x, y] = at(e);
        ctx.beginPath();
        ctx.moveTo(x, y);
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        const ctx = e.currentTarget.getContext('2d');
        if (!ctx) return;
        const [x, y] = at(e);
        ctx.lineTo(x, y);
        ctx.stroke();
        onChange(false);
      }}
      onPointerUp={() => { drawing.current = false; }}
      onPointerCancel={() => { drawing.current = false; }}
    />
  );
}

/**
 * The delivery receipt (seen-open-verticals-task.md, wave 2, item 7): the
 * customer signs on the device with a finger; the signature is kept with the
 * order (record_delivery_receipt) and the receipt prints with it.
 */
export function DeliveryReceipt({ order, tenantId, shopName, canSign }: {
  order: { id: string; orderNumber?: number | string; order_number?: number | string; customerName?: string | null; items?: any[];
    delivery_signature?: string | null; delivery_signed_by?: string | null; delivery_signed_at?: string | null };
  tenantId: string;
  shopName: string;
  canSign: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { success, handleError, error: toastError } = useToast();
  const [signed, setSigned] = useState({ path: order.delivery_signature || '', by: order.delivery_signed_by || '', at: order.delivery_signed_at || '' });
  const [url, setUrl] = useState('');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(order.customerName || '');
  const [blank, setBlank] = useState(true);
  const [saving, setSaving] = useState(false);
  const padWrap = useRef<HTMLDivElement>(null);
  const [padKey, setPadKey] = useState(0);

  useEffect(() => {
    if (!signed.path) return;
    let alive = true;
    getOrderImageUrls([signed.path]).then((got) => { if (alive) setUrl(got[signed.path] || ''); }).catch(() => undefined);
    return () => { alive = false; };
  }, [signed.path]);

  const save = async () => {
    const canvas = padWrap.current?.querySelector('canvas');
    if (!canvas || blank || name.trim().length < 2 || saving) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
      if (!blob) throw new Error('signature');
      const path = await uploadOrderImage(blob, tenantId, order.id);
      const { error } = await supabase.rpc('record_delivery_receipt', { p_order_id: order.id, p_signature: path, p_signed_by: name.trim() });
      if (error) throw error;
      setSigned({ path, by: name.trim(), at: new Date().toISOString() });
      success(t('orders.receipt.saved'));
      setOpen(false);
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  const print = async () => {
    const html = deliveryReceiptHtml(t as any, {
      shopName, orderNumber: order.orderNumber ?? order.order_number ?? '', customerName: order.customerName || '',
      lines: (order.items || []).map((i: any) => ({ name: i.name || i.garmentType || '', quantity: Number(i.quantity) || 1 })),
      signedBy: signed.by, signedAt: signed.at, signatureUrl: url, locale: i18n.language,
    });
    const ok = await printHtmlContent(html, { paperSize: 'A5', skipRawDevice: true, title: t('orders.receipt.title') });
    if (!ok) toastError(t('inventory.labels.print_failed'));
  };

  return (
    <section className="p-6 rounded-3xl border-2 border-border bg-surface space-y-3" data-testid="delivery-receipt">
      <h3 className="font-black text-content flex items-center gap-2"><FileSignature size={18} className="text-brand" aria-hidden="true" />{t('orders.receipt.title')}</h3>
      {signed.path ? (
        <div className="flex flex-wrap items-center gap-4">
          {url && <img src={url} alt={t('orders.receipt.signature')} className="h-16 rounded-lg border border-border bg-white" referrerPolicy="no-referrer" />}
          <p className="text-sm font-bold text-content">
            {t('orders.receipt.signed_by', { name: signed.by, when: new Date(signed.at).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) })}
          </p>
          <button type="button" onClick={() => void print()} disabled={!url}
            className="ms-auto min-h-11 inline-flex items-center gap-2 px-4 rounded-xl border border-border text-sm font-bold text-content hover:border-brand disabled:opacity-50">
            <Printer size={16} aria-hidden="true" />{t('orders.receipt.print')}
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-content-muted flex-1">{t('orders.receipt.none')}</p>
          {canSign && (
            <button type="button" onClick={() => { setOpen(true); setBlank(true); setPadKey((k) => k + 1); }}
              className="min-h-11 px-4 rounded-xl bg-brand text-white text-sm font-bold">{t('orders.receipt.sign')}</button>
          )}
        </div>
      )}

      {open && (
        <DialogFrame onClose={() => setOpen(false)} labelledBy="receipt-title"
          overlayClassName="flex items-end main-640:items-center justify-center p-0 main-640:p-4"
          panelClassName="bg-surface w-full max-w-lg rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2 id="receipt-title" className="text-lg font-black text-content">{t('orders.receipt.sign')}</h2>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('common.close')} className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-full text-content-muted hover:bg-surface-muted"><X size={20} /></button>
          </div>
          <p className="text-sm text-content">{t('orders.receipt.statement')}</p>
          <div className="space-y-1.5">
            <label htmlFor="receipt-name" className="block text-sm font-bold text-content">{t('orders.receipt.receiver')}</label>
            <input id="receipt-name" type="text" maxLength={120} value={name} onChange={(e) => setName(e.target.value)}
              className="w-full h-12 px-3 rounded-xl border border-border bg-surface text-content" />
          </div>
          <div ref={padWrap} className="space-y-1.5">
            <span className="block text-sm font-bold text-content">{t('orders.receipt.signature')}</span>
            <SignaturePad key={padKey} onChange={setBlank} />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => void save()} disabled={blank || name.trim().length < 2 || saving}
              className="min-h-11 px-5 rounded-xl bg-brand text-white font-bold disabled:opacity-50">{t('orders.receipt.save')}</button>
            <button type="button" onClick={() => { setPadKey((k) => k + 1); setBlank(true); }}
              className="min-h-11 px-4 rounded-xl border border-border text-content font-bold">{t('orders.receipt.clear')}</button>
          </div>
        </DialogFrame>
      )}
    </section>
  );
}
