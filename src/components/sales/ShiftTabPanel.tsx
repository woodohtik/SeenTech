import React, { useState } from 'react';
import { Clock, DollarSign } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PriceDisplay } from '../PriceDisplay';
import DateTimeDisplay from '../DateTimeDisplay';
import ShiftManager from '../ShiftManager';
import type { Shift } from '../../types';

/**
 * The shift tab's own panel, moved out of Sales.tsx as it was
 * (seen-remove-pos-mens-tailoring-task.md, phases 1 and 4): the open shift with
 * its cash operations and its closing (the Z report), or «no open shift».
 *
 * With a selling tab, «no open shift» sends there to open one, as it always did
 * (`onGoToSelling`). Without one -- the selling screen is off for the shop, or
 * the person cannot sell -- the shift opens right here, with the same window.
 */
export default function ShiftTabPanel({ tenantId, shift, onGoToSelling, onShiftOpen, onCashOperations, onCloseShift }: {
  tenantId: string;
  shift: Shift | null;
  /** Present when the section has a selling tab. */
  onGoToSelling?: () => void;
  onShiftOpen: (shift: Shift) => void;
  onCashOperations: () => void;
  onCloseShift: () => void;
}) {
  const { t } = useTranslation();
  const [opening, setOpening] = useState(false);

  if (!shift && opening && !onGoToSelling) {
    return <ShiftManager tenantId={tenantId} onShiftOpen={(s) => { setOpening(false); onShiftOpen(s); }} onCancel={() => setOpening(false)} />;
  }

  return (
    <div className="p-6">
      {!shift ? (
        <div className="bg-surface p-8 rounded-2xl border border-border text-center max-w-md mx-auto">
          <Clock size={48} className="mx-auto text-content-muted mb-4" />
          <h2 className="text-2xl font-bold text-content mb-2">{t('sales.no_active_shift')}</h2>
          <p className="text-content-muted mb-6">{t(onGoToSelling ? 'sales.must_open_shift' : 'sales.must_open_shift_for_money')}</p>
          <button
            onClick={onGoToSelling ?? (() => setOpening(true))}
            className="bg-brand text-white px-6 py-3 rounded-xl font-bold hover:bg-brand/90 transition-colors w-full"
          >
            {t(onGoToSelling ? 'sales.go_to_open_shift' : 'sales.open_shift_here')}
          </button>
        </div>
      ) : (
        <div className="bg-surface p-8 rounded-2xl border border-border max-w-md mx-auto">
          <h2 className="text-2xl font-bold text-content mb-6">{t('sales.current_shift')}</h2>
          <div className="space-y-4 mb-8">
            <div className="flex justify-between items-center py-3 border-b border-border/50">
              <span className="text-content-muted font-medium">{t('sales.employee')}</span>
              <span className="font-bold text-content">{shift.staffName}</span>
            </div>
            <div className="flex justify-between items-center py-3 border-b border-border/50">
              <span className="text-content-muted font-medium">{t('sales.start_time')}</span>
              <DateTimeDisplay date={shift.startTime} showTime={true} />
            </div>
            <div className="flex justify-between items-center py-3 border-b border-border/50">
              <span className="text-content-muted font-medium">{t('sales.opening_balance')}</span>
              <span className="font-bold text-brand"><PriceDisplay amount={shift.openingBalance} /></span>
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            <button
              onClick={onCashOperations}
              className="flex-1 bg-surface-muted text-content py-3 rounded-xl font-bold hover:bg-surface transition-colors flex items-center justify-center gap-2"
            >
              <DollarSign size={18} />
              {t('sales.cash_operations')}
            </button>
            <button
              onClick={onCloseShift}
              className="flex-1 bg-brand text-white py-3 rounded-xl font-bold hover:bg-brand/90 transition-colors"
            >
              {t('sales.close_shift')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
