import { Zap } from 'lucide-react';
import StyleChoices from '../measurements/StyleChoices';
import type { TFunction } from 'i18next';

/** An order line's tailoring block, moved from src/components/Orders.tsx; its options since seen-measurement-templates-task.md, phase 5. */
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
      {/* The line's tailoring options (seen-measurement-templates-task.md, phase 5). */}
      <StyleChoices values={item} />
    </div>
  );
}
