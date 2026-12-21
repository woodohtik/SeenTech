import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal, Plus, Upload } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Sheet, SheetItem } from '../mobile/Sheet';
import { ChipFilterBar } from '../mobile/list/ChipFilterBar';

export type SuppliersTab = 'suppliers' | 'purchase_orders';

/** The two tabs over «الموردين» (moved out of Suppliers.tsx, seen-mobile-first-task.md). */
export function SuppliersTabs({ active, onSelect }: { active: SuppliersTab; onSelect: (tab: SuppliersTab) => void }) {
  const { t } = useTranslation();
  const tab = (key: SuppliersTab, label: string) => (
    <button
      onClick={() => onSelect(key)}
      className={cn(
        'px-6 py-3 font-bold text-sm transition-colors whitespace-nowrap border-b-2',
        active === key ? 'border-brand text-brand' : 'border-transparent text-content-muted hover:text-content',
      )}
    >
      {label}
    </button>
  );
  return (
    <div id="tour-suppliers-tabs" data-tour="suppliers-tabs" className="flex gap-2 border-b border-border pb-px overflow-x-auto">
      {tab('suppliers', t('procurement.suppliers_registry', 'سجل الموردين'))}
      {tab('purchase_orders', t('procurement.purchase_orders_and_returns', 'المشتريات والمرتجعات'))}
    </div>
  );
}

/**
 * seen-mobile-first-task.md, phase 2: over the suppliers' cards under 1024px -- their categories as chips, and
 * ⋯ for adding and importing (the page's buttons above 1024).
 */
export function SuppliersMobileBar({ categories, value, onChange, onAdd, onImport }: {
  categories: { value: string; label: string }[]; value: string; onChange: (c: string) => void; onAdd: () => void; onImport: () => void;
}) {
  const { t } = useTranslation();
  const [tools, setTools] = useState(false);
  return (
    <>
      <ChipFilterBar
        chips={[{ key: 'all', label: t('procurement.category_all', 'الكل') }, ...categories.map((c) => ({ key: c.value, label: c.label }))]}
        value={value} onChange={onChange} label={t('procurement.suppliers_registry')}
        end={(
          <button type="button" onClick={() => setTools(true)} aria-label={t('mobile.page_tools')} className="ms-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-content-muted active:bg-content/5">
            <MoreHorizontal size={20} aria-hidden />
          </button>
        )}
      />
      <Sheet open={tools} onClose={() => setTools(false)} title={t('mobile.page_tools')}>
        <SheetItem icon={<Plus size={20} />} onClick={() => { setTools(false); onAdd(); }}>{t('procurement.add_supplier', 'إضافة مورد')}</SheetItem>
        <SheetItem icon={<Upload size={20} />} onClick={() => { setTools(false); onImport(); }}>{t('procurement.bulk_import_button', 'استيراد موردين')}</SheetItem>
      </Sheet>
    </>
  );
}
