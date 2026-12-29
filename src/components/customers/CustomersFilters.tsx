import { Search, Users, Ruler, History, X, Filter, User, SlidersHorizontal, Building2 } from 'lucide-react';
import { ChalkIcon } from '../ui/seenIconComponents';
import { motion, AnimatePresence } from 'motion/react';
import { IconInput } from '../ui/IconInput';
import { VoiceMicButton } from '../ui/VoiceMicButton';
import { SmartSelect } from '../ui/SmartSelect';
import { cn } from '../../lib/utils';
import type { TFunction } from 'i18next';
import type { Customer } from '../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Customers.tsx. */
interface CustomersFiltersProps {
  voiceSupported: boolean;
  setSearch: React.Dispatch<React.SetStateAction<string>>;
  search: string;
  t: TFunction<"translation", undefined>;
  setShowAdvancedFilters: React.Dispatch<React.SetStateAction<boolean>>;
  showAdvancedFilters: boolean;
  balanceFilter: "all" | "debtor" | "creditor" | "balanced";
  filter: "all" | "measurements" | "recent" | "test" | "b2b" | "b2c";
  sortBy: "date" | "date_asc" | "name" | "balance_desc";
  setSortBy: React.Dispatch<React.SetStateAction<"date" | "date_asc" | "name" | "balance_desc">>;
  setFilter: React.Dispatch<React.SetStateAction<"all" | "measurements" | "recent" | "test" | "b2b" | "b2c">>;
  setBalanceFilter: React.Dispatch<React.SetStateAction<"all" | "debtor" | "creditor" | "balanced">>;
  filteredCustomers: Customer[];
}

export default function CustomersFilters({ voiceSupported, setSearch, search, t, setShowAdvancedFilters, showAdvancedFilters, balanceFilter, filter, sortBy, setSortBy, setFilter, setBalanceFilter, filteredCustomers }: CustomersFiltersProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-col main-900:flex-row gap-3">
        {/* Search Box */}
        <div id="tour-customers-search" data-tour="customers-search" className="flex-1">
          <IconInput
            type="text"
            startIcon={Search}
            endIcon={(() => {
              const icons = [
                voiceSupported ? (
                  <span key="mic" className="me-2 inline-flex">
                    <VoiceMicButton onResult={setSearch} />
                  </span>
                ) : null,
                search ? (
                  <button
                    key="clear"
                    type="button"
                    onClick={() => setSearch('')}
                    className="text-content-muted hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                ) : null,
              ].filter(Boolean);
              return icons.length > 0 ? icons : undefined;
            })()}
            placeholder={t('customers.search_placeholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
    
        {/* Action & Filter Controls */}
        <div className="flex flex-nowrap items-center gap-2 shrink-0">
          {/* Advanced Filters Drawer Toggle Button */}
          <button
            onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            className={cn(
              "px-3 main-640:px-4 py-3 rounded-2xl border font-bold flex items-center gap-2 transition-all cursor-pointer text-sm shadow-sm relative shrink-0",
              showAdvancedFilters || balanceFilter !== 'all' || filter === 'b2b' || filter === 'b2c'
                ? "bg-brand/10 text-brand border-brand/30"
                : "bg-surface text-content border-border hover:bg-surface-muted"
            )}
          >
            <SlidersHorizontal size={18} />
            <span>{t('customers.filters')}</span>
            {(balanceFilter !== 'all' || filter === 'b2b' || filter === 'b2c') && (
              <span className="w-2.5 h-2.5 rounded-full bg-brand animate-pulse" />
            )}
          </button>
    
          {/* Sort Select Dropdown */}
          <SmartSelect
            value={sortBy}
            onChange={(v) => setSortBy(v as any)}
            className="w-auto min-w-[130px] main-640:min-w-[180px] rounded-2xl px-3 main-640:px-4 py-3 text-sm"
            options={[
              { value: 'date', label: t('customers.sort_recent') },
              { value: 'date_asc', label: t('customers.sort_oldest') },
              { value: 'name', label: t('customers.sort_name') },
              { value: 'balance_desc', label: t('customers.sort_highest_debt') },
            ]}
          />
        </div>
      </div>
    
      {/* Advanced Filters Panel Expansion */}
      <AnimatePresence>
        {showAdvancedFilters && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-surface p-4 main-640:p-6 rounded-3xl border border-border shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h4 className="text-sm font-black text-content flex items-center gap-2">
                <Filter size={16} className="text-brand" />
                <span>{t('customers.advanced_filters')}</span>
              </h4>
              <button
                onClick={() => {
                  setFilter('all');
                  setBalanceFilter('all');
                  setSearch('');
                }}
                className="text-sm font-bold text-brand hover:underline cursor-pointer"
              >
                {t('customers.reset_all_filters')}
              </button>
            </div>
    
            <div className="grid grid-cols-1 main-720:grid-cols-2 main-900:grid-cols-3 gap-4">
              {/* Filter by Type */}
              <div className="space-y-2">
                <label className="text-sm font-bold text-content-muted">{t('customers.filter_type_label')}</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: t('common.all') },
                    { id: 'b2c', label: t('customers.filter_b2c') },
                    { id: 'b2b', label: t('customers.filter_b2b') },
                    { id: 'test', label: t('orders.test_data_badge') },
                  ].map(typeItem => (
                    <button
                      key={typeItem.id} data-test-tool={typeItem.id === 'test' || undefined}
                      onClick={() => setFilter(typeItem.id as any)}
                      className={cn(
                        "h-11 px-3 rounded-xl text-sm font-bold border transition-all cursor-pointer",
                        filter === typeItem.id
                          ? "bg-brand text-white border-brand shadow-sm"
                          : "bg-surface-muted text-content-muted border-border hover:text-content"
                      )}
                    >
                      {typeItem.label}
                    </button>
                  ))}
                </div>
              </div>
    
              {/* Filter by Balance */}
              <div className="space-y-2">
                <label className="text-sm font-bold text-content-muted">{t('customers.filter_balance_label')}</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: t('common.all') },
                    { id: 'debtor', label: t('customers.balance_status_debtor') },
                    { id: 'creditor', label: t('customers.balance_status_creditor') },
                    { id: 'balanced', label: t('customers.filter_balanced_zero') },
                  ].map(balItem => (
                    <button
                      key={balItem.id}
                      onClick={() => setBalanceFilter(balItem.id as any)}
                      className={cn(
                        "h-11 px-3 rounded-xl text-sm font-bold border transition-all cursor-pointer",
                        balanceFilter === balItem.id
                          ? "bg-brand text-white border-brand shadow-sm"
                          : "bg-surface-muted text-content-muted border-border hover:text-content"
                      )}
                    >
                      {balItem.label}
                    </button>
                  ))}
                </div>
              </div>
    
              {/* Filter by Measurements */}
              <div className="space-y-2">
                <label className="text-sm font-bold text-content-muted">{t('customers.filter_measurements_label')}</label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: t('common.all') },
                    { id: 'measurements', label: t('customers.filter_has_measurements') },
                    { id: 'recent', label: t('customers.filter_registered_7_days') },
                  ].map(mItem => (
                    <button
                      key={mItem.id}
                      onClick={() => setFilter(mItem.id as any)}
                      className={cn(
                        "h-11 px-3 rounded-xl text-sm font-bold border transition-all cursor-pointer",
                        filter === mItem.id
                          ? "bg-brand text-white border-brand shadow-sm"
                          : "bg-surface-muted text-content-muted border-border hover:text-content"
                      )}
                    >
                      {mItem.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    
      {/* Filter Chips Bar */}
      {/* The filters wrap from a tablet up instead of running off the edge ("بيانا…"). */}
      <div className="flex overflow-x-auto main-640:overflow-visible main-640:flex-wrap pb-1.5 gap-2 scrollbar-hide select-none w-full items-center">
        {[
          { id: 'all', label: t('common.all'), icon: Users },
          { id: 'measurements', label: t('customers.filter_measurements'), icon: Ruler },
          { id: 'b2c', label: t('customers.chip_b2c'), icon: User },
          { id: 'b2b', label: t('customers.chip_b2b'), icon: Building2 },
          { id: 'recent', label: t('customers.filter_recent'), icon: History },
          { id: 'test', label: t('common.test_data'), icon: ChalkIcon },
        ].map((chip) => (
          <button
            key={chip.id} data-test-tool={chip.id === 'test' || undefined}
            onClick={() => setFilter(chip.id as any)}
            className={cn(
              "flex items-center gap-2 h-11 px-4 rounded-full text-sm font-black transition-all border shrink-0 whitespace-nowrap cursor-pointer",
              filter === chip.id 
                ? "bg-brand border-brand text-white shadow-md shadow-brand/20 scale-102" 
                : "bg-surface border-border text-content-muted hover:border-brand/30 hover:text-brand"
            )}
          >
            <chip.icon size={15} />
            <span>{chip.label}</span>
            {filter === chip.id && (
              <span className="bg-white/20 px-2 py-0.5 rounded-full text-sm">
                {filteredCustomers.length}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
