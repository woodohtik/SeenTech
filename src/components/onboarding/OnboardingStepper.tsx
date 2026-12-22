import React from 'react';
import { CheckCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

/** The setup's three steps, as a bar (moved from Onboarding.tsx unchanged). */
export function OnboardingStepper({ steps, current }: { steps: Array<{ id: number; title: string; icon: React.ElementType }>; current: number }) {
  return (
    <div className="flex items-center justify-between relative px-2">
      <div className="absolute top-1/2 left-7 right-7 sm:left-9 sm:right-9 h-0.5 bg-border -translate-y-1/2 z-0" />
      {steps.map((s) => {
        const Icon = s.icon;
        const isActive = current === s.id;
        const isCompleted = current > s.id;
        return (
          <div key={s.id} className="relative z-10 flex flex-col items-center group">
            <div className={cn(
              "w-10 h-10 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center transition-all duration-500 border-4 border-surface-muted",
              isActive ? "bg-brand text-white shadow-xl shadow-brand/30 scale-110" :
              isCompleted ? "bg-success text-white" : "bg-white text-content-muted"
            )}>
              {isCompleted ? <CheckCircle size={18} className="sm:w-6 sm:h-6" /> : <Icon size={18} className="sm:w-6 sm:h-6" />}
            </div>
            <div className="absolute -bottom-8 sm:-bottom-10 whitespace-nowrap text-center">
              <p className={cn(
                "text-sm font-black uppercase transition-colors",
                isActive ? "text-brand" : "text-content-muted"
              )}>{s.title}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
