import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Boxes, ShoppingCart } from 'lucide-react';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { loadGarmentComponentDefaults } from '../../services/garmentComponentsService';
import { materialsNeed, shortagePurchaseLines, type ItemInfo, type Need } from '../../utils/materialsNeed';

/**
 * What the whole order needs before cutting (seen-open-verticals-task.md,
 * wave 3, item 7): the cloth and components against the stock (the branch
 * the order takes its stock from), what is short in red, and «أمر شراء
 * بالنقص» -- a draft purchase order for it, the buyer fills the price and
 * the supplier.
 */
export function MaterialsNeed({ order, tenantId, canBuy }: { order: any; tenantId: string; canBuy: boolean }) {
  const { t } = useTranslation();
  const { success, handleError } = useToast();
  const [needs, setNeeds] = useState<Need[] | null>(null);
  const [items, setItems] = useState<Record<string, ItemInfo>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const lines = (order.items || []).filter((l: any) => (l.type || 'custom') === 'custom');
      const components = await loadGarmentComponentDefaults(tenantId);
      const ids = Array.from(new Set([
        ...lines.map((l: any) => l.fabricId).filter(Boolean),
        ...components.filter((c) => lines.some((l: any) => l.garmentType === c.garment_type)).map((c) => c.item_id),
      ])) as string[];
      if (!ids.length) { if (alive) setNeeds([]); return; }
      const [{ data: itemRows }, { data: tenantRow }] = await Promise.all([
        supabase.from('inventory_items').select('id, name, unit, conversion_rate').in('id', ids),
        supabase.from('tenants').select('inventory_strategy').eq('id', tenantId).maybeSingle(),
      ]);
      // The branch the order takes its stock from, as the cutting does.
      let branch: string | null = order.branchId || order.branch_id || null;
      if ((tenantRow as any)?.inventory_strategy !== 'decentralized') {
        const { data: main } = await supabase.from('branches').select('id').eq('tenant_id', tenantId).eq('is_main', true).maybeSingle();
        branch = (main as any)?.id || branch;
      }
      const { data: stockRows } = await supabase.from('branch_inventory').select('item_id, quantity').in('item_id', ids).is('variant_id', null).eq('branch_id', branch || '');
      const info = Object.fromEntries((itemRows || []).map((r: any) => [r.id, { name: r.name, unit: r.unit, conversion_rate: Number(r.conversion_rate) || 1 }]));
      const stock = Object.fromEntries((stockRows || []).map((r: any) => [r.item_id, Number(r.quantity) || 0]));
      if (!alive) return;
      setItems(info);
      setNeeds(materialsNeed(lines, components, info, stock));
    })().catch(() => { if (alive) setNeeds([]); });
    return () => { alive = false; };
  }, [order.id, order.items, order.branchId, order.branch_id, tenantId]);

  if (!needs || needs.length === 0) return null;
  const short = needs.filter((n) => n.short > 0);

  const buy = async () => {
    if (saving || !short.length) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('create_purchase_order', {
        p_operation_id: globalThis.crypto.randomUUID(),
        p_header: { notes: t('orders.materials.po_note', { n: order.orderNumber ?? order.order_number ?? '' }) },
        p_items: shortagePurchaseLines(needs, items),
      });
      if (error) throw error;
      success(t('orders.materials.po_created', { number: (data as any)?.po_number || '' }));
    } catch (e) { handleError(e); } finally { setSaving(false); }
  };

  return (
    <section className="p-6 rounded-3xl border-2 border-border bg-surface space-y-3" data-testid="materials-need">
      <h3 className="font-black text-content flex items-center gap-2"><Boxes size={18} className="text-brand" aria-hidden="true" />{t('orders.materials.title')}</h3>
      <ul className="space-y-1.5">
        {needs.map((n) => (
          <li key={n.itemId} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 min-h-11 px-4 py-2 rounded-xl border', n.short > 0 ? 'border-danger/40 bg-danger/5' : 'border-border')}>
            <span className="font-bold text-content">{n.name}</span>
            <span className="text-sm text-content-muted tabular-nums">{t('orders.materials.row', { needed: n.needed, available: n.available })}</span>
            {n.short > 0 && <span className="ms-auto text-sm font-black text-danger tabular-nums">{t('orders.materials.short', { short: n.short })}</span>}
          </li>
        ))}
      </ul>
      {short.length > 0 ? (
        canBuy && (
          <button type="button" onClick={() => void buy()} disabled={saving}
            className="min-h-11 px-4 rounded-xl bg-brand text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50">
            <ShoppingCart size={16} aria-hidden="true" />{t('orders.materials.buy_short')}
          </button>
        )
      ) : <p className="text-sm font-bold text-success">{t('orders.materials.enough')}</p>}
    </section>
  );
}
