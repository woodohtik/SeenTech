import { Zap } from 'lucide-react';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Orders.tsx. */
interface OrderLineTailoringProps {
  t: TFunction<"translation", undefined>;
  item: any;
}

export default function OrderLineTailoring({ t, item }: OrderLineTailoringProps) {
  return (
    <div className="grid grid-cols-1 gap-2 text-sm text-content-muted font-bold relative z-10">
      <div className="flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full bg-brand/30" />
        <span>{t('orders.fabric')}: <span className="text-content">{item.fabric === 'custom' ? t('orders.external_fabric') : (item.fabric || t('orders.not_specified'))}</span></span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full bg-brand/30" />
        <span>{t('orders.additions')}: <span className="text-content">{item.additions || t('orders.none')}</span></span>
      </div>
      <div className="flex items-center gap-2 text-brand">
        <Zap size={12} />
        <span>{t('orders.embroidery')}: <span className="font-black">{item.embroidery || t('orders.none')}</span></span>
      </div>
    </div>
  );
}
