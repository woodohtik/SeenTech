import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Bell, CheckCircle2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase/client';
import { cn } from '../../../lib/utils';
import { localeOf } from '../../../lib/direction';
import { notificationRecord, notificationText } from '../../../utils/notificationText';
import type { AppNotification } from '../../../types';

/**
 * The owner's bell (seen-role-readings-gaps-task.md, phase 1): moved from
 * DashboardOwner.tsx as it was -- the shop's last 15 notifications, a
 * low-stock notice written once per item that is under its minimum
 * (get_low_stock_items), and a live refresh when a notification arrives.
 */
export function NotificationsBell({ tenantId }: { tenantId: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Closes on a tap outside it, or Esc (no layer over the page).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const fetchNotifications = useCallback(async () => {
    try {
      // 1. A notice for each stock item under its minimum, once.
      const lowRes = await supabase.rpc('get_low_stock_items' as any, { p_tenant_id: tenantId, p_limit: 500 });
      if (!lowRes.error && Array.isArray(lowRes.data)) {
        const lowStockItems = (lowRes.data as any[]).map((r) => ({ ...r, min_threshold: Number(r.min_threshold) || 0, quantity: Number(r.quantity) || 0 }));
        const { data: existingNotifs } = await supabase.from('notifications').select('id, metadata').eq('tenant_id', tenantId).eq('type', 'inventory');
        for (const item of lowStockItems) {
          const alreadyAlerted = (existingNotifs || []).some((n) => (n.metadata || {}).item_id === item.id);
          if (alreadyAlerted) continue;
          const notice = notificationRecord('low_stock', { item: item.name, qty: item.quantity, unit: item.unit || null, threshold: item.min_threshold }, t, { item_id: item.id, item_name: item.name });
          await supabase.from('notifications').insert({ tenant_id: tenantId, ...notice, type: 'inventory', status: 'unread', created_at: new Date().toISOString() });
        }
      }
      // 2. The list itself.
      const { data } = await supabase.from('notifications').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(15);
      setNotifications((data || []).map((d) => ({
        id: d.id, title: d.title, message: d.message, type: d.type || 'info', createdAt: d.created_at, status: d.status, metadata: d.metadata || {},
      } as unknown as AppNotification)));
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  useEffect(() => {
    if (!tenantId) return;
    void fetchNotifications();
    const channel = supabase.channel('home_notifications')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `tenant_id=eq.${tenantId}` }, () => { void fetchNotifications(); })
      .subscribe();
    const onCleared = () => { void fetchNotifications(); };
    window.addEventListener('data_cleared', onCleared);
    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('data_cleared', onCleared);
    };
  }, [tenantId, fetchNotifications]);

  const markAsRead = async (id: string) => {
    const { error } = await supabase.from('notifications').update({ status: 'read' }).eq('id', id);
    if (error) { console.error('Error marking notification as read:', error); return; }
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, status: 'read' } : n)));
  };

  const markAllAsRead = async () => {
    const { error } = await supabase.from('notifications').update({ status: 'read' }).eq('tenant_id', tenantId).eq('status', 'unread');
    if (error) { console.error('Error marking all notifications as read:', error); return; }
    setNotifications((prev) => prev.map((n) => ({ ...n, status: 'read' })));
  };

  const onPick = async (notif: AppNotification) => {
    if (notif.status !== 'read') await markAsRead(notif.id);
    if (notif.type === 'inventory') {
      const itemName = notif.metadata?.item_name || '';
      navigate(itemName ? `/inventory?filter=low_stock&search=${encodeURIComponent(itemName)}` : '/inventory?filter=low_stock');
    } else if (notif.type === 'order') {
      const orderId = notif.metadata?.order_id || notif.metadata?.orderId;
      navigate(orderId ? `/orders?id=${orderId}` : '/orders');
    } else if (notif.type === 'alert') {
      navigate('/settings?tab=staff');
    } else {
      navigate('/dashboard');
    }
    setOpen(false);
  };

  const unread = notifications.filter((n) => n.status === 'unread').length;
  return (
    <div ref={box} className="relative shrink-0">
      <button type="button" aria-label={t('dashboard.notifications')} aria-expanded={open} onClick={() => setOpen(!open)}
        className="relative min-w-11 min-h-11 inline-flex items-center justify-center p-2 main-640:p-3 bg-surface rounded-xl main-640:rounded-2xl border border-border shadow-sm hover:bg-surface-muted transition-colors">
        <Bell size={18} className="text-content-muted main-640:size-6" />
        {unread > 0 && <span className="absolute top-1.5 right-1.5 main-640:top-2 main-640:right-2 w-2 h-2 main-640:w-3 main-640:h-3 bg-danger border-2 border-surface rounded-full" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute left-0 mt-2 w-72 main-640:w-80 bg-surface rounded-3xl shadow-2xl border border-border z-50 overflow-hidden">
              <div className="p-4 border-b border-border flex justify-between items-center bg-surface-muted/50">
                <h4 className="text-sm font-black text-content">{t('dashboard.notifications')}</h4>
                <div className="flex items-center gap-2">
                  {unread > 0 && <button onClick={markAllAsRead} className="text-sm font-black text-brand hover:underline cursor-pointer">{t('saas.mark_all_read')}</button>}
                  <span className="text-sm font-bold text-brand bg-brand/10 px-2 py-0.5 rounded-full">{unread} {t('dashboard.new_notifications')}</span>
                </div>
              </div>
              <div className="max-h-96 overflow-y-auto p-2 space-y-1">
                {notifications.length > 0 ? notifications.map((notif) => (
                  <div key={notif.id} onClick={() => onPick(notif)}
                    className={cn('p-3 rounded-2xl transition-colors cursor-pointer group flex items-start justify-between', notif.status === 'read' ? 'hover:bg-surface-muted/50 opacity-75' : 'bg-brand/5 hover:bg-brand/10')}>
                    <div className="flex gap-3 flex-1">
                      <div className={cn('p-2 rounded-xl h-fit', notif.type === 'inventory' ? 'bg-[var(--seen-danger-bg)] text-danger' : 'bg-brand/10 text-brand')}>
                        {notif.type === 'inventory' ? <AlertTriangle size={16} /> : <Bell size={16} />}
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-black text-content group-hover:text-brand transition-colors">{notificationText(notif, t).title}</p>
                        <p className="text-sm text-content-muted mt-0.5 leading-relaxed">{notificationText(notif, t).message}</p>
                        <p className="text-sm text-content-muted mt-1 font-bold">{new Date(notif.createdAt).toLocaleTimeString(localeOf(i18n.language), { hour: '2-digit', minute: '2-digit' })}</p>
                      </div>
                    </div>
                    {notif.status === 'unread' && <div className="w-2 h-2 rounded-full bg-brand shrink-0 mt-2 self-start animate-pulse" title="unread" />}
                  </div>
                )) : (
                  <div className="py-8 text-center">
                    <CheckCircle2 size={32} className="text-content-muted/30 mx-auto mb-2" />
                    <p className="text-sm text-content-muted font-bold">{t('dashboard.no_notifications')}</p>
                  </div>
                )}
              </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
