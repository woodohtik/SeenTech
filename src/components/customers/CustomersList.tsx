import { Plus, Search, MoreVertical, UserPlus, Phone, Ruler, Trash2, Edit2, ShoppingBag, Info, Zap, FileText, CheckSquare, Square, DollarSign } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PriceDisplay } from '../PriceDisplay';
import { Pagination } from '../ui/Pagination';
import { cn } from '../../lib/utils';
import type { Customer } from '../../types';
import type { TFunction } from 'i18next';
import type { NavigateFunction } from 'react-router';
import type { UseFormReset } from 'react-hook-form';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Customers.tsx. */
interface CustomersListProps {
  filteredCustomers: Customer[];
  toggleSelectAll: () => void;
  selectedCustomerIds: string[];
  t: TFunction<"translation", undefined>;
  pagedCustomers: Customer[];
  customerBalances: Record<string, number>;
  openDetails: (customer: Customer) => void;
  activeMenuId: string | null;
  toggleSelectCustomer: (id: string) => void;
  getInitials: (name: string) => string;
  setActiveMenuId: React.Dispatch<React.SetStateAction<string | null>>;
  isRtl: boolean;
  openStatement: (customer: Customer) => Promise<void>;
  navigate: NavigateFunction;
  hasBodyMeasurements: boolean;
  sendMeasurementsLink: (customer: Customer) => Promise<void>;
  canEdit: boolean;
  openEditModal: (customer: Customer) => void;
  canDelete: boolean;
  handleDelete: (id: string) => Promise<void>;
  customerOrderCounts: Record<string, number>;
  customerTotalPurchases: Record<string, number>;
  customers: Customer[];
  canCreate: boolean;
  setEditingCustomer: React.Dispatch<React.SetStateAction<Customer | null>>;
  reset: UseFormReset<{ name: string; phone: string; email?: string | null | undefined; companyName?: string | null | undefined; trn?: string | null | undefined; isB2B?: boolean | undefined; priceLevel?: "wholesale" | "retail" | undefined; creditLimit?: unknown; contactName?: string | null | undefined; contactPhone?: string | null | undefined; deliveryAddresses?: string[] | undefined; paymentDepositPercent?: unknown; paymentDueDays?: unknown; address?: string | undefined; city?: string | undefined; latitude?: number | undefined; longitude?: number | undefined; measurements?: { fieldNotes?: unknown; collarType?: string | undefined; cuffType?: string | undefined; pocketType?: string | undefined; chestStyle?: string | undefined; shoulderStyle?: string | undefined; cuttingType?: string | undefined; collarPadding?: "hard" | "soft" | undefined; closureType?: "zipper" | "buttons" | undefined; closureVisibility?: "hidden" | "visible" | undefined; thobeMeasurements?: { collar?: unknown; chest?: unknown; shoulders?: unknown; sleeves?: unknown; length?: unknown; bottomWidth?: unknown; } | undefined; length?: number | undefined; shoulder?: number | undefined; chest?: number | undefined; waist?: number | undefined; hips?: number | undefined; sleeve?: number | undefined; neck?: number | undefined; handWidth?: number | undefined; midSleeveWidth?: number | undefined; cuffLength?: number | undefined; bottomWidth?: number | undefined; sleeveCuff?: number | undefined; sleeveTopWidth?: number | undefined; sleeveHem?: number | undefined; cuffWidth?: number | undefined; bottomHem?: number | undefined; neckFold?: number | undefined; underBust?: number | undefined; backLength?: number | undefined; backWidth?: number | undefined; bustPointLength?: number | undefined; sideLength?: number | undefined; frontWaistLength?: number | undefined; } | undefined; styles?: { neckShape?: string | undefined; sleeveStyle?: string | undefined; pocketType?: string | undefined; } | undefined; notes?: string | null | undefined; isTest?: boolean | undefined; }>;
  setIsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSearch: React.Dispatch<React.SetStateAction<string>>;
  setFilter: React.Dispatch<React.SetStateAction<"all" | "measurements" | "recent" | "test" | "b2b" | "b2c">>;
  setBalanceFilter: React.Dispatch<React.SetStateAction<"all" | "debtor" | "creditor" | "balanced">>;
  customersPage: number;
  CUSTOMERS_PAGE_SIZE: 20;
  setCustomersPage: React.Dispatch<React.SetStateAction<number>>;
}

export default function CustomersList({ filteredCustomers, toggleSelectAll, selectedCustomerIds, t, pagedCustomers, customerBalances, openDetails, activeMenuId, toggleSelectCustomer, getInitials, setActiveMenuId, isRtl, openStatement, navigate, hasBodyMeasurements, sendMeasurementsLink, canEdit, openEditModal, canDelete, handleDelete, customerOrderCounts, customerTotalPurchases, customers, canCreate, setEditingCustomer, reset, setIsModalOpen, setSearch, setFilter, setBalanceFilter, customersPage, CUSTOMERS_PAGE_SIZE, setCustomersPage }: CustomersListProps) {
  return (
    <div className="space-y-3">
      {/* Row Header - Desktop only */}
      {filteredCustomers.length > 0 && (
        <div className="hidden main-900:grid grid-cols-12 gap-4 px-6 py-4 bg-surface rounded-2xl text-sm font-black text-content-muted border border-border/80 shadow-sm items-center">
          <div className="col-span-1 flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleSelectAll();
              }}
              className={cn(
                "p-1.5 rounded-lg transition-all cursor-pointer flex items-center justify-center shrink-0 border",
                selectedCustomerIds.length > 0 && selectedCustomerIds.length === filteredCustomers.length
                  ? "bg-brand border-brand text-white shadow-sm"
                  : "bg-surface-muted/80 text-content-muted border-border hover:text-brand hover:border-brand/40 hover:bg-brand/5"
              )}
              title={selectedCustomerIds.length > 0 && selectedCustomerIds.length === filteredCustomers.length ? t('customers.deselect_all') : t('inventory.select_all')}
            >
              {selectedCustomerIds.length > 0 && selectedCustomerIds.length === filteredCustomers.length ? (
                <CheckSquare size={13} />
              ) : (
                <Square size={13} />
              )}
            </button>
          </div>
          <div className="col-span-3">{t('common.customer')}</div>
          <div className="col-span-2">{t('onboarding.fields.phone')}</div>
          <div className="col-span-1">{t('dashboard.orders_count')}</div>
          <div className="col-span-2">{t('customers.total_purchases')}</div>
          <div className="col-span-2">{t('customers.balance')}</div>
          <div className="col-span-1 text-end"></div>
        </div>
      )}
    
      {pagedCustomers.length > 0 ? (
        pagedCustomers.map((customer, index) => {
          const isSelected = selectedCustomerIds.includes(customer.id);
          const balance = customerBalances[customer.id] || 0;
          return (
            <motion.div
              layout
              key={customer.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => openDetails(customer)}
              className={cn(
                "bg-surface rounded-2xl border transition-all group relative p-3 main-640:p-4 main-900:p-6 cursor-pointer select-none",
                activeMenuId === customer.id ? "z-40" : "z-10",
                isSelected
                  ? "border-brand ring-2 ring-brand/30 bg-brand/5 shadow-md"
                  : "border-border shadow-sm hover:shadow-lg hover:border-brand/40 hover:-translate-y-0.5 active:scale-[0.99]"
              )}
            >
              {/* Desktop 12-col grid row vs Mobile/Tablet Card Layout */}
              <div className="flex flex-col gap-3 main-900:grid main-900:grid-cols-12 main-900:gap-4 main-900:items-center">
                
                {/* MOBILE & TABLET HEADER (< lg) */}
                <div className="flex main-900:hidden items-center justify-between gap-3 border-b border-border/50 pb-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectCustomer(customer.id);
                      }}
                      className={cn(
                        "p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0",
                        isSelected
                          ? "bg-brand text-white shadow-md shadow-brand/20 scale-105"
                          : "bg-surface-muted/90 text-content-muted hover:text-brand hover:bg-brand/10 border border-border"
                      )}
                      title={isSelected ? t('customers.deselect_customer') : t('customers.select_customer')}
                    >
                      {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                    </button>
    
                    <div className="w-9 h-9 bg-brand/10 text-brand rounded-xl flex items-center justify-center text-sm font-black shadow-inner shrink-0">
                      {getInitials(customer.name)}
                    </div>
    
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-content flex items-center gap-1.5 hover:text-brand transition-colors">
                        <span className="truncate">{customer.name}</span>
                        {customer.isB2B && (
                          <span className="bg-brand/10 text-brand px-1.5 py-0.5 rounded-md text-sm font-black shrink-0">B2B</span>
                        )}
                      </h3>
                      <span className="text-sm font-bold text-content-muted/80">
                        #{String(index + 1).padStart(2, '0')}
                      </span>
                    </div>
                  </div>
    
                  <div className="flex items-center gap-2 shrink-0">
                    {customer.isTest && (
                      <span className="bg-[var(--seen-warning-bg)] text-warning px-2 py-0.5 rounded-md text-sm font-black flex items-center gap-0.5">
                        <Zap size={8} />
                        {t('common.test_data')}
                      </span>
                    )}
    
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuId(activeMenuId === customer.id ? null : customer.id);
                        }}
                        className={cn(
                          "p-2 text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 border border-border/60 bg-surface-muted/30 hover:scale-105",
                          activeMenuId === customer.id ? "bg-brand/10 text-brand border-brand/30" : ""
                        )}
                        title={t('common.actions')}
                      >
                        <MoreVertical size={16} />
                      </button>
    
                      <AnimatePresence>
                        {activeMenuId === customer.id && (
                          <>
                            <div role="dialog" aria-modal="true" 
                              className="fixed inset-0 z-30 cursor-default" 
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuId(null);
                              }}
                            />
                            <motion.div
                              initial={{ opacity: 0, scale: 0.95, y: -10 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: -10 }}
                              className={cn(
                                "absolute z-50 bg-surface/95 backdrop-blur-md border border-border shadow-2xl rounded-2xl p-2 min-w-[180px] main-640:min-w-[200px] flex flex-col gap-0.5 mt-1.5 top-full",
                                isRtl ? "left-0 origin-top-left" : "right-0 origin-top-right"
                              )}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="px-2.5 py-1 text-sm font-black text-content-muted/80 uppercase text-start border-b border-border/40 mb-1">
                                {t('customers.customer_options')}
                              </div>
    
                              <button 
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  openDetails(customer);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('customers.view_full_profile')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <Info size={12} />
                                </div>
                              </button>
    
                              <button 
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  openStatement(customer);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('customers.account_statement')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <FileText size={12} />
                                </div>
                              </button>
    
                              <button 
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  navigate(`/orders?customerId=${customer.id}`);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('orders.create_new_order')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <Plus size={12} />
                                </div>
                              </button>
    
                              {/* Only for an activity that takes measurements (Phase 4). */}
                              {hasBodyMeasurements && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  sendMeasurementsLink(customer);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('customers.send_measurements_link')}</span>
                                <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                  <Ruler size={12} />
                                </div>
                              </button>
                              )}
    
                              {canEdit && (
                                <>
                                  <div className="h-px bg-border/60 my-1" />
                                  <button 
                                    type="button"
                                    onClick={() => {
                                      setActiveMenuId(null);
                                      openEditModal(customer);
                                    }}
                                    className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                  >
                                    <span className="truncate">{t('common.edit')}</span>
                                    <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand/80 transition-all">
                                      <Edit2 size={12} />
                                    </div>
                                  </button>
                                </>
                              )}
    
                              {canDelete && (
                                <button 
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    handleDelete(customer.id);
                                  }}
                                  className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-danger hover:text-danger/90 hover:bg-danger/5 transition-all cursor-pointer group"
                                >
                                  <span className="truncate">{t('common.delete')}</span>
                                  <div className="w-6 h-6 rounded-lg bg-[var(--seen-danger-bg)] flex items-center justify-center shrink-0 group-hover:bg-danger/15 text-danger transition-all">
                                    <Trash2 size={12} />
                                  </div>
                                </button>
                              )}
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
    
                {/* MOBILE & TABLET INFO GRID (< lg) */}
                <div className="grid main-900:hidden grid-cols-2 main-640:grid-cols-4 gap-2 text-sm">
                  {/* Phone */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                      <Phone size={10} className="text-brand shrink-0" />
                      {t('onboarding.fields.phone')}
                    </span>
                    <a 
                      href={`tel:${customer.phone}`} 
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex min-h-11 items-center font-bold text-content hover:text-brand transition-colors dir-ltr text-right truncate text-sm"
                    >
                      {customer.phone}
                    </a>
                  </div>
    
                  {/* Orders count */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                      <ShoppingBag size={10} className="text-brand shrink-0" />
                      {t('dashboard.orders_count')}
                    </span>
                    <span className="font-black text-brand text-sm">
                      {customerOrderCounts[customer.id] || 0}
                    </span>
                  </div>
    
                  {/* Total purchases */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted flex items-center gap-1">
                      <DollarSign size={10} className="text-brand shrink-0" />
                      {t('customers.total_purchases_short')}
                    </span>
                    <span className="font-black text-content text-sm">
                      <PriceDisplay amount={customerTotalPurchases[customer.id] || 0} />
                    </span>
                  </div>
    
                  {/* Balance */}
                  <div className="bg-surface-muted/60 p-2.5 rounded-xl border border-border/40 flex flex-col gap-1 justify-center">
                    <span className="text-sm font-bold text-content-muted">
                      {t('customers.balance')}
                    </span>
                    <div className="flex items-center">
                      {(() => {
                        if (balance > 0) {
                          return (
                            <span className="bg-[var(--seen-danger-bg)] text-danger border border-danger/20 px-2 py-0.5 rounded-md text-sm font-black flex items-center gap-1 truncate">
                              <span className="w-1.5 h-1.5 bg-danger rounded-full animate-pulse shrink-0" />
                              <span>{t('customers.debtor')}:</span>
                              <PriceDisplay amount={balance} />
                            </span>
                          );
                        } else if (balance < 0) {
                          return (
                            <span className="bg-[var(--seen-success-bg)] text-success border border-success/20 px-2 py-0.5 rounded-md text-sm font-black flex items-center gap-1 truncate">
                              <span className="w-1.5 h-1.5 bg-success rounded-full shrink-0" />
                              <span>{t('customers.creditor')}:</span>
                              <PriceDisplay amount={Math.abs(balance)} />
                            </span>
                          );
                        } else {
                          return (
                            <span className="text-content-muted font-bold text-sm bg-surface-muted border border-border/50 px-2 py-0.5 rounded-md">
                              0
                            </span>
                          );
                        }
                      })()}
                    </div>
                  </div>
                </div>
    
                {/* DESKTOP COLUMNS (main-900:grid main-900:grid-cols-12) */}
                
                {/* Col 1: Checkbox + Number (main-900:col-span-1) */}
                <div className="hidden main-900:flex col-span-1 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelectCustomer(customer.id);
                    }}
                    className={cn(
                      "p-2 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0",
                      isSelected
                        ? "bg-brand text-white shadow-md shadow-brand/20 scale-105"
                        : "bg-surface-muted/90 text-content-muted hover:text-brand hover:bg-brand/10 border border-border"
                    )}
                    title={isSelected ? t('customers.deselect_customer') : t('customers.select_customer')}
                  >
                    {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                  </button>
                  <span className="inline-flex items-center justify-center bg-surface-muted border border-border/60 text-sm font-black text-content-muted w-6.5 h-6.5 rounded-full shrink-0 shadow-inner">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
    
                {/* Col 2: Name & Type & Initials (main-900:col-span-3) */}
                <div className="hidden main-900:flex col-span-3 items-center gap-3">
                  <div className="w-10 h-10 bg-brand/10 text-brand rounded-xl flex items-center justify-center text-sm font-black shadow-inner shrink-0">
                    {getInitials(customer.name)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-content flex items-center gap-1.5 hover:text-brand transition-colors">
                      <span className="truncate">{customer.name}</span>
                      {customer.isB2B && (
                        <span className="bg-brand/10 text-brand px-1.5 py-0.5 rounded-md text-sm font-black shrink-0">B2B</span>
                      )}
                    </h3>
                    {customer.isTest && (
                      <span className="inline-flex bg-[var(--seen-warning-bg)] text-warning px-1.5 py-0.5 rounded-md text-sm font-black mt-0.5 items-center gap-0.5">
                        <Zap size={8} />
                        {t('common.test_data')}
                      </span>
                    )}
                  </div>
                </div>
    
                {/* Col 3: Phone Number (main-900:col-span-2) */}
                <div className="hidden main-900:flex col-span-2 items-center justify-start gap-2 text-sm text-content-muted">
                  <a 
                    href={`tel:${customer.phone}`} 
                    onClick={(e) => e.stopPropagation()}
                    className="text-sm text-content-muted font-bold flex min-h-11 items-center gap-1 hover:text-brand transition-colors"
                  >
                    <Phone size={12} className="text-brand shrink-0" />
                    <span>{customer.phone}</span>
                  </a>
                </div>
    
                {/* Col 4: Number of Orders (main-900:col-span-1) */}
                <div className="hidden main-900:flex col-span-1 items-center justify-start gap-2 text-sm text-content">
                  <span className="bg-brand/10 text-brand px-2.5 py-0.5 rounded-lg text-sm font-black">
                    {customerOrderCounts[customer.id] || 0}
                  </span>
                </div>
    
                {/* Col 5: Total Purchase Amount (main-900:col-span-2) */}
                <div className="hidden main-900:flex col-span-2 items-center justify-start gap-2 text-sm text-content">
                  <span className="font-bold text-content">
                    <PriceDisplay amount={customerTotalPurchases[customer.id] || 0} />
                  </span>
                </div>
    
                {/* Col 6: Financial Balance (main-900:col-span-2) */}
                <div className="hidden main-900:flex col-span-2 items-center justify-start gap-2">
                  {(() => {
                    if (balance > 0) {
                      return (
                        <span className="bg-[var(--seen-danger-bg)] text-danger border border-danger/20 px-2.5 py-1 rounded-full text-sm font-black whitespace-nowrap flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-danger rounded-full animate-pulse shrink-0" />
                          <span>{t('customers.debtor')}:</span>
                          <PriceDisplay amount={balance} />
                        </span>
                      );
                    } else if (balance < 0) {
                      return (
                        <span className="bg-[var(--seen-success-bg)] text-success border border-success/20 px-2.5 py-1 rounded-full text-sm font-black whitespace-nowrap flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 bg-success rounded-full shrink-0" />
                          <span>{t('customers.creditor')}:</span>
                          <PriceDisplay amount={Math.abs(balance)} />
                        </span>
                      );
                    } else {
                      return (
                        <span className="text-content-muted font-bold text-sm bg-surface-muted/60 border border-border/50 px-2.5 py-1 rounded-full">
                          0
                        </span>
                      );
                    }
                  })()}
                </div>
    
                {/* Col 7: Actions (Desktop only) */}
                <div className="hidden main-900:flex col-span-1 items-center justify-end">
                  <div className="relative flex items-center justify-end">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenuId(activeMenuId === customer.id ? null : customer.id);
                      }}
                      className={cn(
                        "p-2 text-content-muted hover:text-brand hover:bg-brand/10 rounded-xl transition-all cursor-pointer flex items-center justify-center shrink-0 border border-border/60 bg-surface-muted/30 hover:scale-105",
                        activeMenuId === customer.id ? "bg-brand/10 text-brand border-brand/30" : ""
                      )}
                      title={t('common.actions')}
                    >
                      <MoreVertical size={16} />
                    </button>
    
                    <AnimatePresence>
                      {activeMenuId === customer.id && (
                        <>
                          {/* Overlay specifically to catch close clicks */}
                          <div role="dialog" aria-modal="true" 
                            className="fixed inset-0 z-30 cursor-default" 
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(null);
                            }}
                          />
                          
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: -10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: -10 }}
                            className={cn(
                              "absolute z-50 bg-surface/95 backdrop-blur-md border border-border shadow-2xl rounded-2xl p-2 min-w-[180px] main-640:min-w-[200px] flex flex-col gap-0.5 mt-1.5 top-full",
                              isRtl ? "left-0 origin-top-left" : "right-0 origin-top-right"
                            )}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="px-2.5 py-1 text-sm font-black text-content-muted/80 uppercase text-start border-b border-border/40 mb-1">
                              {t('customers.customer_options')}
                            </div>
    
                            {/* View Profile */}
                            <button 
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                openDetails(customer);
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                            >
                              <span className="truncate">{t('customers.view_full_profile')}</span>
                              <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                <Info size={12} />
                              </div>
                            </button>
    
                            {/* Account Statement */}
                            <button 
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                openStatement(customer);
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                            >
                              <span className="truncate">{t('customers.account_statement')}</span>
                              <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                <FileText size={12} />
                              </div>
                            </button>
    
                            {/* Create New Order */}
                            <button 
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                navigate(`/orders?customerId=${customer.id}`);
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                            >
                              <span className="truncate">{t('orders.create_new_order')}</span>
                              <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                <Plus size={12} />
                              </div>
                            </button>
    
                            {/* Send Measurements Link */}
                            {/* Only for an activity that takes measurements (Phase 4). */}
                            {hasBodyMeasurements && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveMenuId(null);
                                sendMeasurementsLink(customer);
                              }}
                              className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                            >
                              <span className="truncate">{t('customers.send_measurements_link')}</span>
                              <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand transition-all">
                                <Ruler size={12} />
                              </div>
                            </button>
                            )}
    
                            {canEdit && (
                              <>
                                <div className="h-px bg-border/60 my-1" />
                                <button 
                                  type="button"
                                  onClick={() => {
                                    setActiveMenuId(null);
                                    openEditModal(customer);
                                  }}
                                  className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-content-muted hover:text-brand hover:bg-brand/5 transition-all cursor-pointer group"
                                >
                                  <span className="truncate">{t('common.edit')}</span>
                                  <div className="w-6 h-6 rounded-lg bg-brand/5 flex items-center justify-center shrink-0 group-hover:bg-brand/15 text-brand/80 transition-all">
                                    <Edit2 size={12} />
                                  </div>
                                </button>
                              </>
                            )}
    
                            {canDelete && (
                              <button 
                                type="button"
                                onClick={() => {
                                  setActiveMenuId(null);
                                  handleDelete(customer.id);
                                }}
                                className="w-full flex items-center justify-between px-2.5 py-2 text-start rounded-xl text-sm font-bold text-danger hover:text-danger/90 hover:bg-danger/5 transition-all cursor-pointer group"
                              >
                                <span className="truncate">{t('common.delete')}</span>
                                <div className="w-6 h-6 rounded-lg bg-[var(--seen-danger-bg)] flex items-center justify-center shrink-0 group-hover:bg-danger/15 text-danger transition-all">
                                  <Trash2 size={12} />
                                </div>
                              </button>
                            )}
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
    
              </div>
            </motion.div>
          );
        })
      ) : customers.length === 0 ? (
        <div className="py-20 flex flex-col items-center justify-center bg-surface rounded-2xl border-2 border-dashed border-border text-content-muted">
          <div className="p-6 bg-brand/10 text-brand rounded-full mb-4">
            <UserPlus size={48} />
          </div>
          <h3 className="text-xl font-black text-content mb-2">{t('customers.no_customers_yet')}</h3>
          <p className="text-sm font-bold">{t('customers.add_first_customer_desc')}</p>
          {canCreate && (
            <button 
              onClick={() => { setEditingCustomer(null); reset({}); setIsModalOpen(true); }}
              className="mt-6 bg-brand text-white px-6 py-3 rounded-2xl font-black hover:bg-brand/90 transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-brand/10"
            >
              <UserPlus size={18} />
              <span>{t('customers.add_first_btn')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="py-20 flex flex-col items-center justify-center bg-surface rounded-2xl border-2 border-dashed border-border text-content-muted">
          <div className="p-6 bg-surface-muted rounded-full mb-4">
            <Search size={48} className="opacity-20" />
          </div>
          <h3 className="text-xl font-black text-content mb-2">{t('customers.no_results')}</h3>
          <p className="text-sm font-bold">{t('customers.no_results_desc')}</p>
          <button 
            onClick={() => { setSearch(''); setFilter('all'); setBalanceFilter('all'); }}
            className="mt-6 text-brand font-black hover:underline cursor-pointer"
          >
            {t('customers.reset_search')}
          </button>
        </div>
      )}
      <Pagination page={customersPage} pageSize={CUSTOMERS_PAGE_SIZE} total={filteredCustomers.length} onPageChange={setCustomersPage} />
    </div>
  );
}
