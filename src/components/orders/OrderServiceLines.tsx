import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Wrench } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { SmartSelect } from '../ui/SmartSelect';
import { PriceDisplay } from '../PriceDisplay';
import { NumberField } from '../ui/NumberField';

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

/** The «أضف خدمة» picker, beside «أضف قطعة». `short`: «+ خدمة», in the one-page order's line of pieces. */
export function AddServiceButton({ services, onAdd, short }: { services: ShopService[]; onAdd: (s: ShopService) => void; short?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (services.length === 0) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={short ? t('orders.add_service') : undefined}
        className="bg-surface-muted text-content px-4 py-2 rounded-xl text-sm font-black hover:bg-brand/10 transition-all flex items-center gap-2 min-h-11">
        <Plus size={14} aria-hidden="true" /> {t(short ? 'inventory.service_badge' : 'orders.add_service')}
      </button>
    );
  }
  return (
    <div data-service-pick="" className="min-w-[14rem]">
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

/**
 * A service line in the order's lines: its name, how many, its price, remove.
 * The same short row as a piece (form/OrderPieceRow), without fabric or measurements.
 */
export function ServiceLineRow({ index, name, quantity, price, onQuantity, onPrice, onRemove, canRemove, lineTotal }: {
  index: number;
  name: string;
  quantity: number;
  price: number;
  onQuantity: (next: number) => void;
  onPrice: (next: number) => void;
  onRemove: () => void;
  canRemove: boolean;
  lineTotal: number;
}) {
  const { t } = useTranslation();
  const field = 'h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-2.5 text-center text-sm font-bold text-content tabular-nums outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';
  return (
    <div className="order-row rounded-2xl bg-surface-muted p-2" data-testid="order-service-line" data-order-row={index}>
      <span aria-hidden="true" className="[grid-area:n] mt-3 grid size-6 place-items-center rounded-lg border border-border bg-surface text-sm font-bold text-content">{index + 1}</span>
      <div className="[grid-area:type] flex h-12 min-w-0 items-center gap-2">
        <Wrench size={16} className="text-brand shrink-0" aria-hidden="true" />
        <span className="min-w-0 truncate font-black text-content">{name}</span>
      </div>
      <div className="[grid-area:fab] flex h-12 min-w-0 items-center">
        <span className="text-sm font-bold px-2 py-0.5 rounded-full bg-brand/10 text-brand">{t('inventory.service_badge')}</span>
      </div>
      <div className="[grid-area:qty] min-w-0">
        <label htmlFor={`order-item-${index}-svc-qty`} className="sr-only">{t('orders.edit_quantity')}</label>
        <NumberField id={`order-item-${index}-svc-qty`} kind="integer" value={quantity}
          onValueChange={(n) => { if (n !== null) onQuantity(n); }} className={field} />
      </div>
      <div className="[grid-area:price] min-w-0">
        <label htmlFor={`order-item-${index}-svc-price`} className="sr-only">{t('orders.piece_price')}</label>
        <NumberField id={`order-item-${index}-svc-price`} kind="money" min={0} value={price}
          onValueChange={(n) => onPrice(n ?? 0)} className={field} />
      </div>
      <span className="[grid-area:meas]" />
      <p className="[grid-area:tot] m-0 flex h-12 items-center justify-end whitespace-nowrap text-sm font-black text-content"><PriceDisplay amount={lineTotal} /></p>
      {canRemove ? (
        <button type="button" onClick={onRemove} aria-label={t('common.delete')}
          className="[grid-area:del] grid size-11 place-items-center self-start rounded-xl text-content-muted hover:bg-danger/10 hover:text-danger">
          <Trash2 size={18} aria-hidden="true" />
        </button>
      ) : <span className="[grid-area:del]" />}
    </div>
  );
}
