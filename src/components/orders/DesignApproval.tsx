import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Copy, MessageCircle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { getOrderImageUrls, isStoredOrderImagePath } from '../../lib/orderImages';
import { openWhatsApp } from '../../utils/whatsapp';

export function designLink(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/d/${token}`;
}

/**
 * The design approval (seen-open-verticals-task.md, wave 3, item 5) in a
 * specialty order's details: pick the design photos, send the link on
 * WhatsApp, see the answer; the owner or manager can pass it by hand.
 */
export function DesignApproval({ order, shopName, customerPhone, canEdit, canOverride }: {
  order: any;
  shopName: string;
  customerPhone: string;
  canEdit: boolean;
  canOverride: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { success, handleError } = useToast();
  const images: string[] = (Array.isArray(order.images) ? order.images : []).filter(isStoredOrderImagePath);
  const [picked, setPicked] = useState<string[]>(Array.isArray(order.design_images) && order.design_images.length ? order.design_images : images);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [state, setState] = useState({
    token: order.design_token as string | null, status: order.design_status as string | null, by: order.design_responded_name as string | null,
    at: order.design_responded_at as string | null, note: order.design_note as string | null, override: order.design_override_at as string | null,
  });
  const [reason, setReason] = useState('');
  const key = images.join('|');
  useEffect(() => {
    if (!images.length) return;
    let alive = true;
    getOrderImageUrls(images).then((got) => { if (alive) setLinks(got); }).catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const send = async () => {
    try {
      const { data, error } = await supabase.rpc('request_design_approval', { p_order_id: order.id, p_images: picked });
      if (error) throw error;
      const token = String(data);
      setState((s) => ({ ...s, token, status: 'pending', by: null, at: null, note: null }));
      const link = designLink(window.location.origin, token);
      openWhatsApp({ phone: customerPhone, message: t('orders.design.whatsapp', { shop: shopName, n: order.orderNumber ?? order.order_number, link }), kind: 'customer' });
      success(t('orders.design.sent'));
    } catch (e) { handleError(e); }
  };
  const override = async () => {
    try {
      const { error } = await supabase.rpc('override_design_approval', { p_order_id: order.id, p_reason: reason });
      if (error) throw error;
      setState((s) => ({ ...s, override: new Date().toISOString() }));
      success(t('orders.design.overridden'));
    } catch (e) { handleError(e); }
  };

  const approved = state.status === 'approved' || !!state.override;
  return (
    <section className="p-6 rounded-3xl border-2 border-border bg-surface space-y-3" data-testid="design-approval">
      <h3 className="font-black text-content flex items-center gap-2"><BadgeCheck size={18} className="text-brand" aria-hidden="true" />{t('orders.design.title')}</h3>
      <p className={cn('text-sm font-bold p-3 rounded-xl', approved ? 'bg-success/10 text-success' : 'bg-surface-muted text-content')} data-testid="design-status">
        {state.status === 'approved'
          ? t('orders.design.approved_by', { name: state.by || '', when: state.at ? new Date(state.at).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) : '' })
          : state.override ? t('orders.design.overridden_note')
          : state.status === 'change_requested' ? t('orders.design.change_requested', { name: state.by || '', note: state.note || '' })
          : state.status === 'pending' ? t('orders.design.pending') : t('orders.design.not_sent')}
      </p>
      {!approved && canEdit && (
        images.length === 0 ? <p className="text-sm text-content-muted">{t('orders.design.add_photos')}</p> : (
          <>
            <ul className="grid grid-cols-3 main-640:grid-cols-6 gap-2">
              {images.map((p) => (
                <li key={p}>
                  <label className="block cursor-pointer">
                    <span className="sr-only">{t('orders.design.pick')}</span>
                    <input type="checkbox" className="peer sr-only" checked={picked.includes(p)}
                      onChange={(e) => setPicked((s) => (e.target.checked ? [...s, p] : s.filter((x) => x !== p)))} />
                    <span className="block aspect-square rounded-xl overflow-hidden border-2 border-border peer-checked:border-brand peer-focus-visible:ring-2 peer-focus-visible:ring-brand">
                      {links[p] && <img src={links[p]} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void send()} disabled={picked.length === 0}
                className="min-h-11 px-4 rounded-xl bg-brand text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50">
                <MessageCircle size={16} aria-hidden="true" />{t(state.token ? 'orders.design.resend' : 'orders.design.send')}
              </button>
              {state.token && (
                <button type="button" onClick={() => { void navigator.clipboard?.writeText(designLink(window.location.origin, state.token!)); success(t('quotes.link_copied')); }}
                  className="min-h-11 px-4 rounded-xl border border-border text-sm font-bold text-content inline-flex items-center gap-2"><Copy size={16} aria-hidden="true" />{t('quotes.copy_link')}</button>
              )}
            </div>
          </>
        )
      )}
      {!approved && canOverride && (
        <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-border">
          <div className="space-y-1 flex-1 min-w-[12rem]">
            <label htmlFor={`design-reason-${order.id}`} className="block text-sm font-bold text-content">{t('orders.design.override_reason')}</label>
            <input id={`design-reason-${order.id}`} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)}
              className="w-full h-12 px-3 rounded-xl border border-border bg-surface text-content" />
          </div>
          <button type="button" onClick={() => void override()} disabled={reason.trim().length < 3}
            className="min-h-11 px-4 rounded-xl border border-border text-sm font-bold text-content disabled:opacity-50">{t('orders.design.override')}</button>
        </div>
      )}
    </section>
  );
}
