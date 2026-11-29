import React, { forwardRef } from 'react';

/**
 * A label per piece, with its owner's name (seen-open-verticals-task.md,
 * wave 3, item 4): a print document at the label's own scale -- the order
 * number, the name, the size, the embroidered name and the department.
 */
export interface PersonLabel { key: string; orderNumber: number | string; name: string; size: string | null; embroidered: string | null; department: string | null }

export const PeopleLabelSheet = forwardRef<HTMLDivElement, { labels: readonly PersonLabel[] }>(function PeopleLabelSheet({ labels }, ref) {
  return (
    <div ref={ref} className="flex flex-wrap gap-2 text-black">
      {labels.map((l) => (
        <div key={l.key} className="seen-label flex flex-col items-center justify-between text-center border border-black/20 rounded p-1 w-[189px] h-[113px]">
          <div className="l-meta text-[10px] font-bold" dir="ltr">#{l.orderNumber}{l.size ? ` · ${l.size}` : ''}</div>
          <div className="l-name text-[12px] font-extrabold leading-tight line-clamp-2">{l.name}</div>
          {l.embroidered && <div className="l-meta text-[10px] font-bold">{l.embroidered}</div>}
          {l.department && <div className="l-meta text-[10px]">{l.department}</div>}
        </div>
      ))}
    </div>
  );
});
