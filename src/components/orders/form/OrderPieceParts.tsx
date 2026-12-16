import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, RotateCcw } from 'lucide-react';
import { cn } from '../../../lib/utils';
import { fabricFromContentUnit, fabricInContentUnit, type LineFabric } from '../../../utils/tailoringOrder';
import type { ContentUnit } from '../../../utils/fabricUomConverter';
import FabricTotalInput from './FabricTotalInput';
import { OrderWindow } from './OrderWindow';

export type PieceFabric = LineFabric & { isExternal: boolean; hasFabric: boolean; contentUnit: ContentUnit };

/**
 * A piece's fabric metres: a line that says them, pressed to set them by hand in a window. The piece's row
 * (OrderPieceRow) and its card (OrderPieceCard, seen-order-measure-inline-task.md) have the same one.
 */
export function PieceFabricLine({ index, pieceName, quantity, fabric, unit, hint, setValue, className }: {
  index: number;
  pieceName: string;
  quantity: number;
  fabric: PieceFabric;
  /** The fabric's unit as a word («م», «ياردة»). */
  unit: string;
  /** What to say while the metres cannot be worked out. */
  hint: string;
  setValue: (path: any, value: any, options?: Record<string, boolean>) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const inUnit = (meters: number) => fabricInContentUnit(meters, fabric.contentUnit);
  const total = fabric.totalMeters === null ? null : inUnit(fabric.totalMeters);
  const id = (part: string) => `order-item-${index}-${part}`;
  return (
    <>
      <button type="button" id={id('fabric-line')} onClick={() => setOpen(true)} data-touch-ok data-order-fabric-line
        aria-haspopup="dialog" aria-label={`${t('orders.fabric_total_label', { unit })}: ${total === null ? hint : total.toFixed(2)}`}
        className={cn('flex min-w-0 items-center gap-1.5 rounded-lg px-1 text-start text-sm font-medium hover:bg-brand/5',
          total === null ? 'text-warning' : 'text-content-muted', className)}>
        <span className="min-w-0 truncate">
          {total === null ? t('orders.fit.fabric_needed') : t(fabric.isManual ? 'orders.fit.fabric_manual' : 'orders.fit.fabric_auto', { total: total.toFixed(2), unit })}
        </span>
        {!fabric.isExternal && <Pencil size={14} aria-hidden="true" className="shrink-0 text-brand" />}
      </button>
      <OrderWindow open={open} onClose={() => setOpen(false)} title={t('orders.fit.fabric_title', { piece: pieceName })} name="fabric">
        <p className="m-0 text-sm font-bold text-content" role="status">
          {fabric.perPieceMeters === null ? <span className="text-content-muted">{hint}</span> : (
            <>
              {t('orders.fabric_line', { perPiece: inUnit(fabric.perPieceMeters).toFixed(2), count: quantity, total: inUnit(fabric.computedMeters ?? 0).toFixed(2), unit })}
              {fabric.contentUnit === 'yard' && <span className="text-content-muted"> {t('orders.fabric_line_in_meters', { meters: (fabric.computedMeters ?? 0).toFixed(2) })}</span>}
            </>
          )}
        </p>
        {fabric.isExternal ? <p className="m-0 text-sm font-bold text-content-muted">{t('orders.fabric_external_note')}</p> : (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={id('fabric-total')} className="text-sm font-bold text-content-muted">{t('orders.fabric_total_label', { unit })}</label>
          <FabricTotalInput id={id('fabric-total')} value={total}
            onCommit={(value) => {
              setValue(`items.${index}.consumedMeters`, fabricFromContentUnit(value, fabric.contentUnit), { shouldDirty: true });
              setValue(`items.${index}.fabricManual`, true, { shouldDirty: true });
            }} />
          {fabric.isManual && (
            <>
              <span className="rounded-lg border border-warning/20 bg-[var(--seen-warning-bg)] px-2 py-1 text-sm font-black text-warning">{t('orders.fabric_manual_badge')}</span>
              <button type="button" className="flex min-h-11 items-center gap-1 px-2 text-sm font-bold text-brand hover:underline"
                onClick={() => {
                  setValue(`items.${index}.fabricManual`, false, { shouldDirty: true });
                  setValue(`items.${index}.consumedMeters`, 0);
                }}>
                <RotateCcw size={14} aria-hidden="true" /> {t('orders.fabric_reset')}
              </button>
            </>
          )}
        </div>
        )}
      </OrderWindow>
    </>
  );
}
