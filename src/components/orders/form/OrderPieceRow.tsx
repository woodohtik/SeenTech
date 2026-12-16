import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListPlus, Minus, Plus, Trash2 } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { CurrencySymbol } from '../../CurrencySymbol';
import { PriceDisplay } from '../../PriceDisplay';
import { SmartSelect } from '../../ui/SmartSelect';
import { PieceFabricLine, type PieceFabric } from './OrderPieceParts';
import { OrderWindow } from './OrderWindow';
import { NumberField } from '../../ui/NumberField';

/**
 * A piece of the new order as one short row instead of a card
 * (seen-quick-start-and-no-scroll-order-task.md, phase 3): its number, type,
 * fabric, quantity, price, total and the bin. For the activities with neither body
 * measurements nor preferences; the others have OrderPieceCard (seen-order-measure-inline-task.md).
 * One line when the LIST is 860px wide or more, two under that, four
 * on a phone, under 520px (`.order-row` in index.css -- by the list's own
 * width, not the screen's). The quantity's field is never under 64px between
 * its two 44px buttons, nor the price's under 112px beside the riyal's mark
 * (seen-home-order-login-polish-task.md, phase 2).
 *
 * What the card had and the row has no room for is one press away, and none
 * of it is gone:
 *   - the fabric's metres: a line under the fabric's name, pressed to set them by hand;
 *   - the activity's own fields, the size table, the curtain calculator: «تفاصيل».
 */
export const ROW_INPUT = 'h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-2.5 text-sm font-semibold text-content outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';
// 44px, a finger's width (seen-home-order-login-polish-task.md, phase 2); the row's grid keeps 64px for the number between them.
const STEP = 'grid w-11 shrink-0 place-items-center rounded-xl border border-border bg-surface text-content hover:border-brand/40 disabled:opacity-40';

export interface OrderPieceRowProps {
  index: number;
  item: Record<string, any>;
  /** This line's errors from the form. */
  errors?: Record<string, any>;
  register: (path: any) => any;
  setValue: (path: any, value: any, options?: Record<string, boolean>) => void;
  /** What the piece is called in windows: «ثوب 1». */
  pieceName: string;
  typePlaceholder: string;
  fabricOptions: { value: string; label: string }[];
  /** The fabric select's value (an item's id, or the customer's own cloth). */
  fabricValue: string;
  onFabric: (value: string) => void;
  fabric: PieceFabric;
  /** The shop deducts fabric, and this line has one: its metres are shown. */
  showFabric: boolean;
  /** The fabric's unit as a word («م», «ياردة»). */
  unit: string;
  /** What to say while the metres cannot be worked out (the thobe formula needs measurements; elsewhere they are typed). */
  fabricHint: string;
  /** The customer's own cloth outside men's tailoring: the price is labour only. */
  labourOnly?: boolean;
  /** The activity's own fields for this piece, shown in the «تفاصيل» window; null: no such fields. */
  details?: React.ReactNode;
  /** How many of them are filled. */
  detailsFilled?: number;
  canRemove: boolean;
  onRemove: () => void;
}

export function OrderPieceRow({
  index, item, errors, register, setValue, pieceName, typePlaceholder, fabricOptions, fabricValue, onFabric,
  fabric, showFabric, unit, fabricHint, labourOnly, details, detailsFilled = 0, canRemove, onRemove,
}: OrderPieceRowProps) {
  const { t } = useTranslation();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
  const setQuantity = (next: number) =>
    setValue(`items.${index}.quantity`, Math.max(1, Math.floor(next) || 1), { shouldValidate: true, shouldDirty: true });
  const id = (part: string) => `order-item-${index}-${part}`;
  const bad = 'border-danger ring-2 ring-danger';

  return (
    // 6px around on a phone, where every pixel is the price's (a 360px phone leaves the row 310px); 8px from the two-line layout up.
    <div className="order-row rounded-2xl bg-surface-muted p-1.5 @min-[520px]:p-2" data-order-row={index}>
      <span aria-hidden="true" className="[grid-area:n] mt-3 grid size-6 place-items-center rounded-lg border border-border bg-surface text-sm font-bold text-content">{index + 1}</span>

      <div className="[grid-area:type] min-w-0">
        <label htmlFor={id('type')} className="sr-only">{t('orders.item_type')}</label>
        <input id={id('type')} {...register(`items.${index}.garmentType`)} aria-invalid={!!errors?.garmentType}
          className={cn(ROW_INPUT, errors?.garmentType && bad)} placeholder={typePlaceholder} />
      </div>

      <div className="[grid-area:fab] min-w-0" aria-invalid={!!errors?.fabric}>
        <SmartSelect value={fabricValue} onChange={onFabric} options={fabricOptions} placeholder={t('orders.choose_fabric')}
          className={cn('w-full rounded-xl bg-surface', errors?.fabric && 'ring-2 ring-danger')} />
        {showFabric && (
          <PieceFabricLine index={index} pieceName={pieceName} quantity={quantity} fabric={fabric} unit={unit} hint={fabricHint} setValue={setValue} className="mt-1 min-h-7 w-full" />
        )}
        {labourOnly && <p className="m-0 mt-1 px-1 text-sm font-medium text-content-muted" data-testid="labour-only-hint">{t('orders.labour_only_price')}</p>}
      </div>

      <div className="[grid-area:qty] flex min-w-0 items-stretch gap-1">
        <button type="button" onClick={() => setQuantity(quantity - 1)} disabled={quantity <= 1} aria-label={t('orders.decrease_quantity')} data-touch-ok className={STEP}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <label htmlFor={id('qty')} className="sr-only">{t('orders.quantity_pieces')}</label>
        {/* Whole pieces only (NumberField drops what follows a decimal point); empty on leaving is one. */}
        <NumberField id={id('qty')} kind="integer" value={item.quantity === '' ? null : item.quantity ?? null}
          onValueChange={(n) => setValue(`items.${index}.quantity`, n === null ? '' : n, { shouldValidate: true, shouldDirty: true })}
          onBlur={() => setQuantity(Number(item.quantity))}
          aria-invalid={!!errors?.quantity}
          className={cn(ROW_INPUT, 'px-1 text-center font-black', errors?.quantity && bad)} />
        <button type="button" onClick={() => setQuantity(quantity + 1)} aria-label={t('orders.increase_quantity')} data-touch-ok className={STEP}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="[grid-area:price] relative min-w-0">
        <label htmlFor={id('price')} className="sr-only">{t('orders.piece_price')}</label>
        <NumberField id={id('price')} kind="money" min={0} value={item.price === '' ? null : Number(item.price ?? 0)}
          onValueChange={(n) => setValue(`items.${index}.price`, n ?? 0, { shouldValidate: true, shouldDirty: true })}
          aria-invalid={!!errors?.price} className={cn(ROW_INPUT, 'pe-7', errors?.price && bad)} />
        <CurrencySymbol className="pointer-events-none absolute end-2.5 top-1/2 h-3.5 w-auto -translate-y-1/2 text-content-muted" />
      </div>

      <div className="[grid-area:meas] flex min-w-0 items-start gap-1.5 empty:hidden">
        {details && (
          <button type="button" id={id('details')} onClick={() => setDetailsOpen(true)} aria-haspopup="dialog" aria-invalid={!!errors?.attributes}
            className={cn('flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content hover:border-brand',
              errors?.attributes && bad)}>
            <ListPlus size={18} aria-hidden="true" className="shrink-0 text-brand" />
            <span className="truncate">{detailsFilled > 0 ? t('orders.fit.details_count', { count: detailsFilled }) : t('orders.fit.details')}</span>
          </button>
        )}
      </div>

      <p className="[grid-area:tot] m-0 flex h-12 items-center justify-end whitespace-nowrap text-sm font-black text-content" aria-label={t('orders.line_measure.total')}>
        <PriceDisplay amount={quantity * (Number(item.price) || 0)} />
      </p>

      {canRemove ? (
        <button type="button" onClick={onRemove} aria-label={t('common.delete')}
          className="[grid-area:del] grid size-11 place-items-center self-start rounded-xl text-content-muted hover:bg-danger/10 hover:text-danger">
          <Trash2 size={18} aria-hidden="true" />
        </button>
      ) : <span className="[grid-area:del]" />}

      {details && (
        <OrderWindow open={detailsOpen} onClose={() => setDetailsOpen(false)} title={t('orders.fit.details_title', { piece: pieceName })} wide name="details">
          {details}
        </OrderWindow>
      )}
    </div>
  );
}

export default OrderPieceRow;
