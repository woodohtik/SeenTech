import React from 'react';

/**
 * seen-order-invoice-partial-payment-task.md, phase 3-B: the document itself, beside the order (the left in
 * Arabic, the right in English), like paper on a desk: a light grey ground, the document white on it with a
 * soft shadow, its name and size above it. A document taller than the window scrolls inside this column
 * only; on a phone it follows the card down the page.
 */
export default function SavedOrderDocument({ label, size, children }: {
  /** «الفاتورة الضريبية المبسطة», «فاتورة ضريبية (مؤسسة لها رقم ضريبي)» or «إيصال الطلب». */
  label: string;
  /** 80mm or A4. */
  size: string;
  children: React.ReactNode;
}) {
  return (
    <section data-saved-document aria-label={label} className="flex min-w-0 flex-col rounded-[18px] bg-[#E3E8ED] p-3.5 main-900:min-h-0">
      <div className="flex items-center justify-between px-1 pb-2.5 text-sm font-bold text-[#28445c]">
        <span>{label}</span>
        <span dir="ltr">{size}</span>
      </div>
      <div className="flex min-w-0 flex-1 items-start justify-center overflow-x-auto p-1 main-900:min-h-0 main-900:overflow-y-auto">
        {children}
      </div>
    </section>
  );
}
