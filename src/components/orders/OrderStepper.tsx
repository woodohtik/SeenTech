import { useEffect, useRef } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { OrderStatus } from '../../types';
import { cn } from '../../lib/utils';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import type { WorkflowStage } from '../../types/expansion';
import { getOrderStatusDisplay } from '../orderStatusConfig';

const ORDER_STAGES: OrderStatus[] = [
  'measurements_taken',
  'cutting',
  'sewing',
  'embroidery',
  'ironing_packaging',
  'ready',
  'delivered'
];
const OrderStepper = ({ currentStatus, stages }: { currentStatus: string; stages?: WorkflowStage[] }) => {
  const { t } = useTranslation();
  // نشاط ديناميكي (غير mens_tailoring): يعرض مراحل عمله الفعلية بدل التسلسل
  // الثابت، مستبعداً المرحلتين الختاميتين (delivered/cancelled) من الشريط
  // نفسه تماماً كما يفعل ORDER_STAGES الثابت أصلاً.
  const dynamicStages = stages && stages.length > 0
    ? stages.filter((s) => !s.is_terminal || s.stage_key === 'delivered').map((s) => s.stage_key)
    : null;
  const activeStages = dynamicStages ?? ORDER_STAGES;
  const currentIdx = activeStages.indexOf(currentStatus === 'partial_delivered' ? 'ready' : currentStatus);

  // شريط المراحل يحتاج تمريراً أفقياً لغاية 7 مراحل (min-w-[600px]) بلا أي
  // مؤشر على وجود محتوى مخفي -- قد يفوت المستخدم أن الطلب في مرحلة متقدمة
  // (seen-tablet-mobile-ux-review.md بند 11). يُمرَّر للمرحلة الحالية تلقائياً
  // عند الفتح، وتُضاف تظليلات حافة (fade) توضّح أن هناك مزيداً يُمكن تمريره.
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeStageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activeStageRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [currentIdx]);

  return (
    <div className="relative bg-surface p-6 rounded-2xl border border-border shadow-sm mb-8">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent rounded-e-[2rem] z-20" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-surface to-transparent rounded-s-[2rem] z-20" />
      {/* overflow-x-auto also clips vertically: the padding keeps the active
          stage's ring and scale inside the scroller instead of cut off. */}
      <div ref={scrollRef} className="overflow-x-auto pt-3 pb-1">
      {/* Each stage its own width, labels on two lines if need be, and room at
          both ends past the edge fades: "جاهز للاستلام" read "جاه…"
          (seen-merchant-trial-test-2026-11-26.md, phase 4). */}
      <div className="relative flex justify-between items-start gap-2 px-8 w-max min-w-full">
        {/* Progress Line */}
        <div className="absolute top-5 right-10 left-10 h-0.5 bg-surface-muted -z-0" />
        <div
          className="absolute top-5 start-10 h-0.5 bg-brand transition-all duration-700 ease-in-out -z-0"
          style={{ width: `${Math.max(0, (currentIdx / (activeStages.length - 1)) * 100)}%` }}
        />

        {activeStages.map((status, idx) => {
          const config = getOrderStatusDisplay(status, stages || []);
          const Icon = config.icon;
          const isCompleted = idx <= currentIdx;
          const isActive = idx === currentIdx;

          return (
            <div key={status} ref={isActive ? activeStageRef : undefined} className="relative flex flex-col items-center gap-3 z-10 w-[5.5rem] shrink-0">
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center transition-all duration-500 border-4 border-surface shadow-sm",
                isCompleted ? "bg-brand text-white" : "bg-surface-muted text-content-muted",
                isActive && "ring-8 ring-brand/10 scale-110 shadow-lg"
              )}>
                <Icon size={18} />
                {isCompleted && !isActive && idx < currentIdx && (
                  <motion.div 
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="absolute -top-1 -start-1 bg-success text-white rounded-full p-0.5 border-2 border-surface"
                  >
                    <CheckCircle2 size={10} />
                  </motion.div>
                )}
              </div>
              <div className="flex flex-col items-center">
                <span className={cn(
                  "text-sm font-black text-center leading-tight px-1 py-1 rounded-lg transition-colors",
                  isActive ? "text-brand bg-brand/5" : isCompleted ? "text-brand" : "text-content-muted"
                )}>
                  {t(config.labelKey)}
                </span>
                {isActive && (
                  <motion.div 
                    layoutId="active-indicator"
                    className="w-1 h-1 bg-brand rounded-full mt-1"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
};

export { ORDER_STAGES };
export default OrderStepper;
