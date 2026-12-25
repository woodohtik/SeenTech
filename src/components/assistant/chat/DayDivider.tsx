import React from 'react';

/** «اليوم»، «أمس» or the date, in a small strip in the middle (item 5): 12.5px, padding 5px 12px 6px, 7.5px corners. */
export function DayDivider({ label }: { label: string }) {
  return (
    <div
      data-day-divider=""
      className="self-center mt-[10px] rounded-[7.5px] bg-[var(--sc-chip)] pt-[5px] px-[12px] pb-[6px] text-[12.5px] leading-[15px] text-[var(--sc-muted)] shadow-[var(--sc-shadow)]"
    >
      {label}
    </div>
  );
}
