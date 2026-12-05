import { Plus, X, Wallet, Coins, TrendingUp, TrendingDown } from 'lucide-react';
import { motion } from 'motion/react';
import { PriceDisplay } from '../PriceDisplay';
import type { TFunction } from 'i18next';
import type { Staff } from '../../types';
import { MyShiftSummary } from './myShift/MyShiftSummary';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface CashDrawerDetailsProps {
  shouldReduceMotion: boolean | null;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  setShowCashDrawerDetails: React.Dispatch<React.SetStateAction<boolean>>;
  currentStaff: Staff | null;
  shiftId: string | undefined;
  cashDrawerBalance: number;
  cashDrawerBreakdown: { opening: number; sales: number; deposits: number; withdrawals: number; returns: number; total: number; };
  fetchCashDrawerBalance: () => Promise<void>;
  toastSuccess: (message: string, description?: string | undefined) => void;
}

export default function CashDrawerDetails({ shouldReduceMotion, isRtl, t, setShowCashDrawerDetails, currentStaff, shiftId, cashDrawerBalance, cashDrawerBreakdown, fetchCashDrawerBalance, toastSuccess }: CashDrawerDetailsProps) {
  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md overflow-y-auto font-sans">
      <motion.div
        initial={shouldReduceMotion ? false : { scale: 0.95, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={shouldReduceMotion ? undefined : { scale: 0.95, opacity: 0, y: 20 }}
        transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', damping: 25, stiffness: 200 }}
        className="relative w-full max-w-md rounded-3xl bg-surface shadow-2xl flex flex-col my-auto border border-border overflow-hidden text-start"
        dir={isRtl ? 'rtl' : 'ltr'}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-6 border-b border-border bg-surface shrink-0 bg-brand/5">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-brand/10 text-brand rounded-2xl shrink-0 shadow-sm">
              <Wallet size={24} />
            </div>
            <div>
              <h2 className="text-lg font-black text-content">{t('sales.cash_drawer_details')}</h2>
              <p className="text-sm font-bold text-content-muted mt-0.5">{t('sales.shift_cash_details')}</p>
            </div>
          </div>
          <button
            onClick={() => setShowCashDrawerDetails(false)}
            aria-label={t('common.close')}
            className="p-2 hover:bg-surface-muted rounded-full transition-colors text-content-muted"
          >
            <X size={20} />
          </button>
        </div>
    
        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Employee / Shift info */}
          <div className="flex justify-between items-center text-sm font-bold text-content-muted bg-surface-muted/35 px-4 py-2.5 rounded-xl border border-border">
            <span>{t('pos.employee_label')} <span className="text-content font-extrabold">{currentStaff?.name || t('sales.unknown')}</span></span>
            <span>{t('pos.shift_id_label')} <span className="font-sans text-content font-extrabold">#{shiftId?.slice(-6).toUpperCase()}</span></span>
          </div>
    
          {/* Main Cash Drawer Indicator */}
          <div className="bg-success/10 border border-success/20 rounded-3xl p-5 text-center space-y-2">
            <span className="text-sm font-black text-success block uppercase">
              {t('sales.expected_cash')}
            </span>
            <div className="text-3xl font-black text-success">
              <PriceDisplay amount={cashDrawerBalance} />
            </div>
            <p className="text-sm text-content-muted">
              {t('sales.expected_cash_desc')}
            </p>
          </div>
    
          {/* «ورديتي» (seen-reports-by-role-study.md, section 3.4) */}
          <MyShiftSummary shiftId={shiftId} />

          {/* Operations Breakdown Grid */}
          <div className="space-y-3.5">
            <h3 className="text-sm font-black text-content-muted uppercase">{t('sales.flow_details')}</h3>
            
            <div className="grid grid-cols-1 gap-3">
              {/* Opening Balance */}
              <div className="flex items-center justify-between p-3.5 bg-surface-muted/30 border border-border rounded-2xl">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-info/10 text-info rounded-xl">
                    <Coins size={18} />
                  </div>
                  <span className="text-sm font-bold text-content">{t('sales.opening_balance')}</span>
                </div>
                <span className="text-sm font-black text-content">
                  <PriceDisplay amount={cashDrawerBreakdown.opening} />
                </span>
              </div>
    
              {/* Cash Sales */}
              <div className="flex items-center justify-between p-3.5 bg-surface-muted/30 border border-border rounded-2xl">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-[var(--seen-success-bg)] text-success rounded-xl">
                    <TrendingUp size={18} />
                  </div>
                  <span className="text-sm font-bold text-content">{t('sales.cash_sales')}</span>
                </div>
                <span className="text-sm font-black text-success">
                  + <PriceDisplay amount={cashDrawerBreakdown.sales} />
                </span>
              </div>
    
              {/* Cash Deposits */}
              {cashDrawerBreakdown.deposits > 0 && (
                <div className="flex items-center justify-between p-3.5 bg-surface-muted/30 border border-border rounded-2xl">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-[var(--seen-success-bg)] text-success rounded-xl">
                      <Plus size={18} />
                    </div>
                    <span className="text-sm font-bold text-content">{t('sales.cash_deposits')}</span>
                  </div>
                  <span className="text-sm font-black text-success">
                    + <PriceDisplay amount={cashDrawerBreakdown.deposits} />
                  </span>
                </div>
              )}
    
              {/* Cash Returns (Subtracted) */}
              {cashDrawerBreakdown.returns > 0 && (
                <div className="flex items-center justify-between p-3.5 bg-surface-muted/30 border border-border rounded-2xl">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-[var(--seen-danger-bg)] text-danger rounded-xl">
                      <TrendingDown size={18} />
                    </div>
                    <span className="text-sm font-bold text-content">{t('sales.cash_returns')}</span>
                  </div>
                  <span className="text-sm font-black text-danger">
                    - <PriceDisplay amount={cashDrawerBreakdown.returns} />
                  </span>
                </div>
              )}
    
              {/* Cash Withdrawals / Expenditures */}
              {cashDrawerBreakdown.withdrawals > 0 && (
                <div className="flex items-center justify-between p-3.5 bg-surface-muted/30 border border-border rounded-2xl">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-[var(--seen-danger-bg)] text-danger rounded-xl">
                      <X size={18} />
                    </div>
                    <span className="text-sm font-bold text-content">{t('sales.expenses_withdrawals')}</span>
                  </div>
                  <span className="text-sm font-black text-danger">
                    - <PriceDisplay amount={cashDrawerBreakdown.withdrawals} />
                  </span>
                </div>
              )}
            </div>
          </div>
    
          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={() => {
                fetchCashDrawerBalance();
                toastSuccess(t('pos.cash_drawer_refreshed'));
              }}
              className="flex-1 py-3 bg-surface border border-border text-content hover:bg-surface-muted rounded-xl transition-all font-bold text-sm text-center flex items-center justify-center gap-2 active:scale-95"
            >
              <Coins size={16} />
              <span>{t('sales.refresh_data')}</span>
            </button>
            <button
              onClick={() => setShowCashDrawerDetails(false)}
              className="flex-1 py-3 bg-brand text-white hover:bg-brand/90 rounded-xl transition-all font-bold text-sm text-center active:scale-95"
            >
              {t('pos.close_window')}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
