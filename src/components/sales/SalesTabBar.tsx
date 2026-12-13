import React from 'react';
import { Clock, FileText, Monitor, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { salesSubTabs, type SalesSubTab, type SalesTopTab } from './salesSections';
import SalesAssistantButton from './SalesAssistantButton';

const TOP: Record<SalesTopTab, { icon: typeof Monitor; label: string }> = {
  pos: { icon: Monitor, label: 'sales.pos' },
  invoices: { icon: FileText, label: 'sales.invoices' },
  returns: { icon: RotateCcw, label: 'sales.returns' },
  shifts: { icon: Clock, label: 'sales.shifts' },
};

const SUB: Record<SalesSubTab, string> = {
  pos_main: 'sales.new_sale',
  sales_record: 'sales.sales_record',
  credit_notes: 'sales.credit_notes',
  returns_main: 'sales.returns',
  returns_record: 'sales.returns_record',
  shifts_main: 'sales.current_shift', // not the tab's own word again (ت9)
  shifts_record: 'sales.shifts_record',
};

/**
 * The two tab bars of «المبيعات» / «الصندوق والفواتير», moved out of Sales.tsx as
 * they were (seen-remove-pos-mens-tailoring-task.md, phase 1). Which tabs there
 * are is decided by sales/salesSections; the look is the one the screen had.
 */
export default function SalesTabBar({ tabs, tab, subTab, onTab, onSubTab }: {
  tabs: SalesTopTab[];
  tab: SalesTopTab;
  subTab: SalesSubTab;
  onTab: (tab: SalesTopTab) => void;
  onSubTab: (subTab: SalesSubTab) => void;
}) {
  const { t } = useTranslation();
  return (
    // From 720px the two tab bars share one line -- the products start a row
    // higher on a tablet (seen-ui-responsive-alignment-audit-task.md, question 3).
    <div className="main-720:flex main-720:items-center main-720:border-b main-720:border-border/50">
      {/* Primary Top Tabs */}
      <div id="tour-pos-tabs" data-tour="pos-tabs" className="flex px-4 main-640:px-6 gap-4 main-640:gap-6 border-b main-720:border-b-0 border-border/60 overflow-x-auto scrollbar-hide whitespace-nowrap scroll-smooth main-720:shrink-0 main-720:pt-3">
        {tabs.map((key) => {
          const TabIcon = TOP[key].icon;
          return (
            <button
              key={key}
              onClick={() => onTab(key)}
              className={cn(
                "pb-3.5 text-sm font-black flex items-center gap-2 border-b-2 transition-all shrink-0 cursor-pointer",
                tab === key ? "border-brand text-brand" : "border-transparent text-content-muted hover:text-content"
              )}
            >
              <TabIcon size={16} />
              <span>{t(TOP[key].label)}</span>
            </button>
          );
        })}
      </div>

      {/* Sub Tabs: none for a tab with one section (seen-full-live-test-2026-12-13-task.md, ت9) */}
      {salesSubTabs(tab).length > 1 && <div id="tour-pos-subtabs" data-tour="pos-subtabs" className="flex px-4 main-640:px-6 gap-2 main-640:gap-2.5 py-2.5 bg-surface-muted/40 main-720:bg-transparent overflow-x-auto scrollbar-hide scroll-smooth w-full main-720:w-auto main-720:min-w-0 main-720:flex-1 main-720:justify-end border-b main-720:border-b-0 border-border/50">
        {salesSubTabs(tab).map((key) => (
          <button
            key={key}
            onClick={() => onSubTab(key)}
            className={cn(
              "px-3.5 py-1.5 main-640:px-4 main-640:py-2 rounded-xl text-sm font-black transition-all shrink-0 whitespace-nowrap cursor-pointer",
              subTab === key ? "bg-brand text-white shadow-sm" : "bg-surface text-content-muted border border-border hover:border-brand/40 hover:text-content"
            )}
          >
            {/* In its own tab the record is «الفواتير»; under the selling tab it keeps its name. */}
            {t(tab === 'invoices' && key === 'sales_record' ? 'sales.invoices' : SUB[key])}
          </button>
        ))}
      </div>}

      {/* «المساعد», last, while the cashier's cart is on screen (seen-assistant-button-sales-side-task.md). */}
      <SalesAssistantButton />
    </div>
  );
}
