import { cn } from '../../lib/utils';
import type { TabType } from './settingsTabType';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Settings.tsx. */
interface SettingsTabBarProps {
  tabsContainerRef: React.RefObject<HTMLDivElement | null>;
  TABS: { id: TabType; label: string; icon: any; visible: boolean; group: string; }[];
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  highlightActiveTab: boolean;
}

export default function SettingsTabBar({ tabsContainerRef, TABS, activeTab, setActiveTab, highlightActiveTab }: SettingsTabBarProps) {
  return (
    <div className="relative hidden main-900:block">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-surface to-transparent z-10" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-surface to-transparent z-10" />
      <div ref={tabsContainerRef} className="flex gap-2 overflow-x-auto pb-3 pt-1 scrollbar-none">
      {TABS.filter(tab => tab.visible).map(tab => {
        const TabIcon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-black whitespace-nowrap transition-all duration-300 border shrink-0 cursor-pointer",
              isActive
                ? cn(
                    "bg-brand text-white border-brand shadow-md shadow-brand/15",
                    highlightActiveTab && "ring-4 ring-brand/40 scale-105 shadow-xl bg-brand/90"
                  )
                : "bg-surface text-content-muted border-border hover:bg-surface-muted hover:text-content"
            )}
          >
            <TabIcon size={16} />
            <span>{tab.label}</span>
          </button>
        );
      })}
      </div>
    </div>
  );
}
