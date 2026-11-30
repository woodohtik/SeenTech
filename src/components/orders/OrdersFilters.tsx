import { Search, Barcode, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { SmartSelect } from '../ui/SmartSelect';
import { DatePicker } from '../ui/DatePicker';
import { IconInput } from '../ui/IconInput';
import { VoiceMicButton } from '../ui/VoiceMicButton';
import { getOrderStatusDisplay } from '../orderStatusConfig';
import type { TFunction } from 'i18next';
import type { WorkflowStage } from '../../types/expansion';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface OrdersFiltersProps {
  voiceSupported: boolean;
  setSearch: React.Dispatch<React.SetStateAction<string>>;
  setIsScannerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  t: TFunction<"translation", undefined>;
  search: string;
  statusFilter: string;
  setStatusFilter: React.Dispatch<React.SetStateAction<string>>;
  statusOptions: string[];
  workflowStages: WorkflowStage[];
  startDate: string;
  setStartDate: React.Dispatch<React.SetStateAction<string>>;
  endDate: string;
  setEndDate: React.Dispatch<React.SetStateAction<string>>;
  vertical: string;
  sortMode: "recent" | "occasion";
  setSortMode: React.Dispatch<React.SetStateAction<"recent" | "occasion">>;
}

export default function OrdersFilters({ voiceSupported, setSearch, setIsScannerOpen, t, search, statusFilter, setStatusFilter, statusOptions, workflowStages, startDate, setStartDate, endDate, setEndDate, vertical, sortMode, setSortMode }: OrdersFiltersProps) {
  return (
    <div className="flex flex-col main-720:flex-row gap-4">
      <div id="tour-orders-search" data-tour="orders-search" className="flex-1">
        <IconInput
          type="text"
          startIcon={Search}
          endIcon={[
            ...(voiceSupported ? [
              <span key="mic" className="me-2 inline-flex">
                <VoiceMicButton onResult={setSearch} />
              </span>,
            ] : []),
            <button
              key="scan"
              type="button"
              onClick={() => setIsScannerOpen(true)}
              aria-label={t('pos.scan_barcode')}
              // A 44px tap box around the 18px icon, the layout unchanged (audit finding 16).
              className="p-[13px] -m-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-full cursor-pointer"
            >
              <Barcode size={18} />
            </button>,
          ]}
          placeholder={t('orders.search_placeholder')}
          data-orders-search="true"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
    
      {/* No card around the filters: they sit on the same line and at the
          same 48px height as the search box (founder, 2026-11-20). The
          padded card made this block 81px tall next to a 48px field. */}
      <div className="flex flex-wrap items-center gap-2 main-640:gap-3">
        <div className="flex items-center gap-2 flex-1 main-640:flex-none min-w-[140px] main-640:min-w-[180px]">
          <SmartSelect
            value={statusFilter}
            onChange={(val) => setStatusFilter(val)}
            options={[
              { value: '', label: t('orders.all_statuses') },
              ...statusOptions.map((status) => ({
                value: status,
                label: t(getOrderStatusDisplay(status, workflowStages).labelKey)
              }))
            ]}
            // Same look as the search box beside it.
            className="bg-surface rounded-xl shadow-none"
          />
        </div>
    
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-[140px]">
            <DatePicker value={startDate} onChange={setStartDate} placeholder={t('common.from', 'من')} triggerClassName="bg-surface hover:bg-surface border-border rounded-xl shadow-none" />
          </div>
          {/* One range «من — إلى»: the second field already says «إلى» (audit finding 09). */}
          <span className="text-content-muted text-sm" aria-hidden="true">—</span>
          <div className="min-w-[140px]">
            <DatePicker value={endDate} onChange={setEndDate} placeholder={t('common.to', 'إلى')} triggerClassName="bg-surface hover:bg-surface border-border rounded-xl shadow-none" />
          </div>
        </div>
    
        {vertical === 'womens_tailoring' && (
          <button
            type="button"
            aria-pressed={sortMode === 'occasion'}
            onClick={() => setSortMode(sortMode === 'occasion' ? 'recent' : 'occasion')}
            className={cn('min-h-11 px-4 rounded-xl border text-sm font-bold', sortMode === 'occasion' ? 'bg-brand text-white border-brand' : 'bg-surface text-content border-border hover:border-brand')}
          >
            {t('orders.sort_occasion')}
          </button>
        )}
    
        {(statusFilter || startDate || endDate) && (
          <button
            onClick={() => {
              setStatusFilter('');
              setStartDate('');
              setEndDate('');
            }}
            className="p-2 text-danger hover:bg-danger/10 rounded-xl transition-all"
            title={t('orders.clear_filters')}
          >
            <X size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
