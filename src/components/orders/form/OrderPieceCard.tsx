import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListPlus, Minus, Plus, Trash2, Wrench } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { CurrencySymbol } from '../../CurrencySymbol';
import { PriceDisplay } from '../../PriceDisplay';
import { SmartSelect } from '../../ui/SmartSelect';
import { NumberField } from '../../ui/NumberField';
import { OrderWindow } from './OrderWindow';
import { PieceFabricLine, type PieceFabric } from './OrderPieceParts';
import { useOrderFit } from './OrderInlinePage';

/**
 * The chosen piece over the payment (seen-order-measure-inline-task.md, phase 2 ب-1): everything its row had
 * (OrderPieceRow), two columns -- the type and the fabric, the quantity and the price. Its first line is its name,
 * its total, the fabric's metres, «تفاصيل» as an icon, and the bin. The measurements' button is gone: the
 * measurements and the preferences are on the page beside it.
 */
const CARD = 'flex shrink-0 flex-col rounded-2xl border border-border bg-surface shadow-sm';
/** A short page (the notes in one line under the payment): 6px inside and 4 between, not 8 and 6. */
const cardRoom = (compact: boolean) => (compact ? 'gap-1 p-1.5' : 'gap-1.5 p-2');
// 16px on a phone (seen-mobile-first-task.md: no zoom on focus), 14px from 900px.
const FIELD = 'h-[48px] min-[900px]:h-[44px] min-h-0 w-full min-w-0 rounded-xl border border-border bg-surface px-2.5 text-base min-[900px]:text-sm font-semibold text-content outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';
const STEP = 'grid w-11 shrink-0 place-items-center rounded-lg text-content hover:bg-brand/5 disabled:opacity-40';
const ICON = 'grid size-10 shrink-0 place-items-center rounded-xl';
const BAD = 'border-danger ring-2 ring-danger';

/** − the number +, one box. */
function Quantity({ id, value, onValue, onBlur, onStep, quantity, bad }: {
  id: string; value: number | null; onValue: (n: number | null) => void; onBlur?: () => void; onStep: (next: number) => void; quantity: number; bad?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex h-[48px] min-[900px]:h-[44px] min-w-0 items-stretch rounded-xl border border-border bg-surface focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20', bad && BAD)}>
      <button type="button" onClick={() => onStep(quantity - 1)} disabled={quantity <= 1} aria-label={t('orders.decrease_quantity')} data-touch-ok className={STEP}>
        <Minus size={16} aria-hidden="true" />
      </button>
      <label htmlFor={id} className="sr-only">{t('orders.quantity_pieces')}</label>
      <NumberField id={id} kind="integer" value={value} onValueChange={onValue} onBlur={onBlur} aria-invalid={!!bad}
        className="h-full min-h-0 w-full min-w-0 flex-1 bg-transparent px-0 text-center text-base font-black text-content outline-none focus-visible:shadow-none" />
      <button type="button" onClick={() => onStep(quantity + 1)} aria-label={t('orders.increase_quantity')} data-touch-ok className={STEP}>
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/** The price of one piece, its name inside the box. */
function Price({ id, value, onValue, bad }: { id: string; value: number | null; onValue: (n: number | null) => void; bad?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex h-[48px] min-[900px]:h-[44px] min-w-0 items-center rounded-xl border border-border bg-surface pe-2 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20', bad && BAD)}>
      <span aria-hidden="true" className="shrink-0 ps-2.5 text-sm font-semibold text-content-muted">{t('orders.fit.price')}</span>
      <NumberField id={id} aria-label={t('orders.piece_price')} kind="money" min={0} value={value} onValueChange={onValue} aria-invalid={!!bad}
        className="h-full min-h-0 w-full min-w-0 flex-1 bg-transparent px-1 text-center text-base font-black text-content outline-none focus-visible:shadow-none" />
      <CurrencySymbol className="pointer-events-none h-3.5 w-auto shrink-0 text-content-muted" />
    </div>
  );
}

function Top({ name, total, icon, children, onRemove, canRemove }: {
  name: string; total: number; icon?: React.ReactNode; children?: React.ReactNode; onRemove: () => void; canRemove: boolean;
}) {
  const { t } = useTranslation();
  // A short page: the estimated fabric is here instead of over «حفظ الطلب» (seen-order-notes-photos-visible-task.md).
  const { compact, meters } = useOrderFit();
  return (
    <div className="flex min-h-10 min-w-0 items-center gap-1.5 ps-1">
      {icon}
      <h3 className="m-0 min-w-0 max-w-[45%] shrink-0 truncate text-base font-extrabold text-content">{name}</h3>
      <p className="m-0 shrink-0 whitespace-nowrap text-sm font-bold text-content-muted" aria-label={t('orders.line_measure.total')}><PriceDisplay amount={total} /></p>
      {compact && typeof meters === 'number' && (
        <p data-card-fabric="" className="m-0 shrink-0 whitespace-nowrap text-sm font-bold text-content-muted">{t('orders.fit.fabric_short', { meters: meters.toFixed(2) })}</p>
      )}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-1">{children}</div>
      {canRemove && (
        <button type="button" onClick={onRemove} aria-label={t('common.delete')} data-touch-ok className={cn(ICON, 'text-content-muted hover:bg-danger/10 hover:text-danger')}>
          <Trash2 size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export interface OrderPieceCardProps {
  index: number;
  item: Record<string, any>;
  /** This line's errors from the form. */
  errors?: Record<string, any>;
  register: (path: any) => any;
  setValue: (path: any, value: any, options?: Record<string, boolean>) => void;
  /** «ثوب 1». */
  pieceName: string;
  typePlaceholder: string;
  fabricOptions: { value: string; label: string }[];
  /** The fabric select's value (an item's id, or the customer's own cloth). */
  fabricValue: string;
  onFabric: (value: string) => void;
  fabric: PieceFabric;
  /** The shop deducts fabric, and this line has one: its metres are shown. */
  showFabric: boolean;
  unit: string;
  fabricHint: string;
  /** The customer's own cloth outside men's tailoring: the price is labour only. */
  labourOnly?: boolean;
  /** The activity's own fields for this piece, shown in the «تفاصيل» window; null: no such fields. */
  details?: React.ReactNode;
  detailsFilled?: number;
  canRemove: boolean;
  onRemove: () => void;
}

export function OrderPieceCard({
  index, item, errors, register, setValue, pieceName, typePlaceholder, fabricOptions, fabricValue, onFabric,
  fabric, showFabric, unit, fabricHint, labourOnly, details, detailsFilled = 0, canRemove, onRemove,
}: OrderPieceCardProps) {
  const { t } = useTranslation();
  const { compact } = useOrderFit();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
  const setQuantity = (next: number) =>
    setValue(`items.${index}.quantity`, Math.max(1, Math.floor(next) || 1), { shouldValidate: true, shouldDirty: true });
  const id = (part: string) => `order-item-${index}-${part}`;
  const detailsName = detailsFilled > 0 ? t('orders.fit.details_count', { count: detailsFilled }) : t('orders.fit.details');

  return (
    <section data-order-piece-card={index} aria-label={pieceName} className={cn(CARD, cardRoom(compact))}>
      <Top name={pieceName} total={quantity * (Number(item.price) || 0)} onRemove={onRemove} canRemove={canRemove}>
        {showFabric && <PieceFabricLine index={index} pieceName={pieceName} quantity={quantity} fabric={fabric} unit={unit} hint={fabricHint} setValue={setValue} className="min-h-10" />}
        {details && (
          <button type="button" id={id('details')} onClick={() => setDetailsOpen(true)} aria-haspopup="dialog" aria-invalid={!!errors?.attributes} aria-label={detailsName} title={detailsName} data-touch-ok
            className={cn(ICON, 'relative border border-border text-brand hover:border-brand', errors?.attributes && BAD)}>
            <ListPlus size={18} aria-hidden="true" />
            {detailsFilled > 0 && <span aria-hidden="true" className="absolute end-1 top-1 size-2 rounded-full bg-brand" />}
          </button>
        )}
      </Top>

      {/* The fabric's name is the long one. */}
      <div className="grid grid-cols-[2fr_3fr] gap-1.5">
        <div className="min-w-0">
          <label htmlFor={id('type')} className="sr-only">{t('orders.item_type')}</label>
          <input id={id('type')} {...register(`items.${index}.garmentType`)} aria-invalid={!!errors?.garmentType}
            className={cn(FIELD, errors?.garmentType && BAD)} placeholder={typePlaceholder} />
        </div>
        <div className="min-w-0" aria-invalid={!!errors?.fabric}>
          <SmartSelect value={fabricValue} onChange={onFabric} options={fabricOptions} placeholder={t('orders.choose_fabric')}
            className={cn('h-[48px] min-[900px]:h-[44px] min-h-0 w-full rounded-xl bg-surface', errors?.fabric && 'ring-2 ring-danger')} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {/* Whole pieces only; empty on leaving is one. */}
        <Quantity id={id('qty')} quantity={quantity} onStep={setQuantity} bad={!!errors?.quantity} value={item.quantity === '' ? null : item.quantity ?? null}
          onValue={(n) => setValue(`items.${index}.quantity`, n === null ? '' : n, { shouldValidate: true, shouldDirty: true })} onBlur={() => setQuantity(Number(item.quantity))} />
        <Price id={id('price')} bad={!!errors?.price} value={item.price === '' ? null : Number(item.price ?? 0)}
          onValue={(n) => setValue(`items.${index}.price`, n ?? 0, { shouldValidate: true, shouldDirty: true })} />
      </div>
      {labourOnly && <p className="m-0 px-1 text-sm font-medium text-content-muted" data-testid="labour-only-hint">{t('orders.labour_only_price')}</p>}

      {details && (
        <OrderWindow open={detailsOpen} onClose={() => setDetailsOpen(false)} title={t('orders.fit.details_title', { piece: pieceName })} wide name="details">
          {details}
        </OrderWindow>
      )}
    </section>
  );
}

/** A service line (OrderServiceLines) in the same card: its name, how many, its price. */
export function OrderServiceCard({ index, name, quantity, price, onQuantity, onPrice, onRemove, canRemove }: {
  index: number; name: string; quantity: number; price: number;
  onQuantity: (next: number) => void; onPrice: (next: number) => void; onRemove: () => void; canRemove: boolean;
}) {
  const { compact } = useOrderFit();
  return (
    <section data-order-piece-card={index} data-testid="order-service-line" aria-label={name} className={cn(CARD, cardRoom(compact))}>
      <Top name={name} total={quantity * price} onRemove={onRemove} canRemove={canRemove} icon={<Wrench size={16} className="shrink-0 text-brand" aria-hidden="true" />} />
      <div className="grid grid-cols-2 gap-1.5">
        <Quantity id={`order-item-${index}-svc-qty`} quantity={quantity} value={quantity} onValue={(n) => { if (n !== null) onQuantity(n); }} onStep={onQuantity} />
        <Price id={`order-item-${index}-svc-price`} value={price} onValue={(n) => onPrice(n ?? 0)} />
      </div>
    </section>
  );
}

export default OrderPieceCard;
