import React, { forwardRef } from 'react';
import Barcode from 'react-barcode';
import { isValidEan13 } from '../../lib/barcode';
import type { LabelData } from '../../utils/labels';

/**
 * The labels as they print (seen-open-verticals-task.md, wave 1, fabric
 * stores item 5): a print document at the label's own scale -- its small
 * sizes are the label's, not the screen's. The dialog shows it as the
 * preview and hands its markup to the label pages (utils/labelPrint).
 */
export const LabelSheet = forwardRef<HTMLDivElement, { labels: readonly LabelData[]; price: (n: number) => string }>(
  function LabelSheet({ labels, price }, ref) {
    return (
      <div ref={ref} className="flex flex-wrap gap-2 text-black">
        {labels.map((l, i) => (
          <div key={`${l.key}-${i}`} className="seen-label flex flex-col items-center justify-between text-center border border-black/20 rounded p-1 w-[189px] h-[113px]">
            <div className="l-name text-[11px] font-extrabold leading-tight line-clamp-2">{l.name}</div>
            {l.variant && <div className="l-meta text-[10px] font-bold">{l.variant}</div>}
            <div className="l-meta text-[10px] font-bold">{price(l.price)}</div>
            {l.barcode
              ? <Barcode value={l.barcode} format={isValidEan13(l.barcode) ? 'EAN13' : 'CODE128'} height={28} width={1.2} fontSize={9} margin={0} />
              : <div className="l-meta text-[10px]">—</div>}
          </div>
        ))}
      </div>
    );
  },
);
