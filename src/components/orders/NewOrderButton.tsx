import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Play, Plus } from 'lucide-react';
import { useHelpClip } from '../help/useHelpClip';
import { warmPickList } from './customerPickList';

/**
 * «إنشاء طلب جديد» in the head of «الطلبات» (moved out of Orders.tsx as it was, seen-help-clips-task.md,
 * phase 1), with its help clip: hover on a computer, a long press on a phone; once watched, a small ▶ on
 * its corner. The tour's id stays on it (config/tourSteps.ts, step orders_new).
 * The pointer resting on it, or the focus, reads the page's customers ahead (seen-order-speed-number-fields-task.md, phase 1).
 */
export function NewOrderButton({ onClick, tenantId }: { onClick: () => void; tenantId?: string }) {
  const { t } = useTranslation();
  const help = useHelpClip('new_order');
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="relative w-full main-640:w-auto">
      <button
        ref={button}
        id="tour-orders-new-btn"
        data-tour="orders-new-btn"
        onClick={onClick}
        {...help.props}
        onPointerEnter={() => { if (tenantId) void warmPickList(tenantId); }}
        onFocus={() => { if (tenantId) void warmPickList(tenantId); }}
        className="w-full main-640:w-auto justify-center bg-brand text-white min-h-11 px-4 main-640:px-6 py-2.5 main-640:py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-brand/90 transition-all shadow-lg shadow-brand/10 [-webkit-touch-callout:none] select-none"
      >
        <Plus size={20} />
        <span>{t('orders.create_new_order')}</span>
      </button>
      {help.badge && (
        <button
          type="button"
          aria-label={`${t('help.clips.watch')}: ${t('orders.create_new_order')}`}
          onClick={() => help.open(button.current)}
          className="absolute -top-2 -end-2 grid size-6 place-items-center rounded-full border-2 border-surface bg-brand text-white shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          <Play size={10} aria-hidden="true" className="fill-current" />
        </button>
      )}
    </div>
  );
}
