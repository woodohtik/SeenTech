import React from 'react';
import { cn } from '../../lib/utils';

export type ReportTabItem = { id: string; label: string; icon: React.ComponentType<{ size?: number; className?: string }> };

/**
 * The report tabs (moved out of Reports.tsx; seen-full-live-test-2026-12-13-task.md, ت10). They wrap onto a second
 * line: they used to run past the screen in one sideways-scrolling row, with the last tab cut. The ids stay
 * (#reports-tabs-nav-container for the tour, #tab-btn-<id> for the golden paths).
 */
export function ReportTabsNav({ tabs, active, onSelect }: { tabs: readonly ReportTabItem[]; active: string; onSelect: (id: string) => void }) {
  return (
    <div id="reports-tabs-nav-container" className="w-full">
      <div role="tablist" className="flex flex-wrap items-center gap-1.5 main-640:gap-2 bg-surface p-1.5 main-640:p-2 rounded-2xl border border-border shadow-sm">
        {tabs.map((tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            id={`tab-btn-${tab.id}`}
            key={tab.id}
            onClick={() => onSelect(tab.id)}
            className={cn(
              'flex items-center gap-1.5 main-640:gap-2 px-3 main-640:px-5 py-2 main-640:py-2.5 rounded-lg main-640:rounded-xl font-black text-sm transition-all',
              active === tab.id ? 'bg-brand text-white shadow-lg shadow-brand/10' : 'text-content-muted hover:bg-surface-muted',
            )}
          >
            <tab.icon size={16} className="shrink-0 main-640:w-[18px] main-640:h-[18px]" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
