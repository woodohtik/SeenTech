import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Wrench } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { SmartSelect } from '../ui/SmartSelect';
import { PriceDisplay } from '../PriceDisplay';

/**
 * Services on a tailoring order (seen-open-verticals-task.md, wave 1, shared
 * item 5): an alteration, labour, the urgent fee -- the shop's own services
 * (products marked «خدمة»), with a price and no fabric. The server saves them
 * like the POS's product lines, so the workshop never sees them.
 */
export interface ShopService { id: string; name: string; price: number; addsToUrgent: boolean }

export function useShopServices(tenantId: string | null | undefined) {
  const [services, setServices] = useState<ShopService[]>([]);
  useEffect(() => {
    if (!tenantId) return;
    let live = true;
    supabase.from('inventory_items').select('id, name, price_per_unit, adds_to_urgent')
      .eq('tenant_id', tenantId).eq('is_service', true).order('name')
      .then(({ data, error }) => {
        if (!live || error) return;
        setServices((data || []).map((r: any) => ({ id: r.id, name: r.name, price: Number(r.price_per_unit) || 0, addsToUrgent: !!r.adds_to_urgent })));
      });
    return () => { live = false; };
  }, [tenantId]);
  return services;
}

/** A form line for a service: no fabric, its name as the line's name. */
export function serviceLine(s: ShopService) {
  return { serviceId: s.id, garmentType: s.name, fabric: '', fabricId: '', quantity: 1, price: s.price, consumedMeters: 0, fabricManual: false, attributes: {} };
}

/** The «أضف خدمة» picker, beside «أضف قطعة». */
export function AddServiceButton({ services, onAdd }: { services: ShopService[]; onAdd: (s: ShopService) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (services.length === 0) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="bg-surface-muted text-content px-4 py-2 rounded-xl text-sm font-black hover:bg-brand/10 transition-all flex items-center gap-2 min-h-11">
        <Plus size={14} aria-hidden="true" /> {t('orders.add_service')}
      </button>
    );
  }
  return (
    <div className="min-w-[14rem]">
      <SmartSelect
        value=""
        label={t('orders.add_service')}
        onChange={(id) => { const s = services.find((x) => x.id === id); if (s) onAdd(s); setOpen(false); }}
        className="w-full bg-surface rounded-xl shadow-sm"
        options={[{ value: '', label: t('orders.choose_service') }, ...services.map((s) => ({ value: s.id, label: s.name }))]}
      />
    </div>
  );
}

/** A service line in the order's lines: its name, how many, its price, remove. */
export function ServiceLineRow({ index, name, quantity, register, onQuantity, onRemove, canRemove, lineTotal }: {
  index: number;
  name: string;
  quantity: number;
  register: (path: any) => any;
  onQuantity: (next: number) => void;
  onRemove: () => void;
  canRemove: boolean;
  lineTotal: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-end gap-4 bg-surface-muted p-4 main-640:p-5 rounded-2xl border border-transparent" data-testid="order-service-line">
      <div className="flex-1 min-w-[10rem] flex items-center gap-2 min-h-12">
        <Wrench size={16} className="text-brand shrink-0" aria-hidden="true" />
        <span className="font-black text-content">{name}</span>
        <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-brand/10 text-brand">{t('inventory.service_badge')}</span>
      </div>
      <div className="space-y-1">
        <label htmlFor={`order-item-${index}-svc-qty`} className="block text-sm font-bold text-content">{t('orders.edit_quantity')}</label>
        <input id={`order-item-${index}-svc-qty`} type="number" inputMode="numeric" min={1} dir="ltr" value={quantity}
          onChange={(e) => onQuantity(Number(e.target.value))}
          className="w-20 h-12 px-2 rounded-xl border border-border bg-surface text-center font-bold text-content tabular-nums" />
      </div>
      <div className="space-y-1">
        <label htmlFor={`order-item-${index}-svc-price`} className="block text-sm font-bold text-content">{t('orders.piece_price')}</label>
        <input id={`order-item-${index}-svc-price`} type="number" inputMode="decimal" min={0} step="0.01" dir="ltr"
          {...register(`items.${index}.price`)}
          className="w-28 h-12 px-2 rounded-xl border border-border bg-surface text-center font-bold text-content tabular-nums" />
      </div>
      <div className="min-h-12 flex items-center font-black text-content"><PriceDisplay amount={lineTotal} /></div>
      {canRemove && (
        <button type="button" onClick={onRemove} aria-label={t('common.delete')}
          className="min-w-11 min-h-11 inline-flex items-center justify-center rounded-xl text-danger hover:bg-danger/10">
          <Trash2 size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
