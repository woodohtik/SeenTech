import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { mobileTabsFor, navLabelKey, NAVIGATION_CONFIG } from '../../config/navigation';
import { brandName, pageName } from '../../lib/pageTitle';
import { MobileTopBar } from './MobileTopBar';
import { MobileTabBar } from './MobileTabBar';
import { CreateSheet, useCreateActions } from './CreateSheet';
import { MoreSheet } from './MoreSheet';

export interface MobileShellProps {
  role: string | null | undefined;
  can: (permission: string) => boolean;
  /** Sees every section (the owner, the platform's people), as in the sidebar. */
  all: boolean;
  modules: readonly string[];
  vertical: string | null | undefined;
  /** The sections the sidebar shows, with their names: the page's name comes from them. */
  nav: readonly { to: string; label: string }[];
  tenantId?: string | null;
  shopName: string;
  person: { name: string; role: string; to?: string };
  onLock?: () => void;
  onLogout: () => void;
  onAssistant?: () => void;
  /** Under the impersonation notice, when there is one. */
  top?: number;
}

/**
 * seen-mobile-first-task.md, phase 1: the phone's shell under 1024px, in the drawer's and the old top
 * bar's place (Layout.tsx). Spec: docs/responsive/specs/mobile-shell.md.
 */
export function MobileShell({ role, can, all, modules, vertical, nav, tenantId, shopName, person, onLock, onLogout, onAssistant, top }: MobileShellProps) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const [sheet, setSheet] = useState<'create' | 'more' | null>(null);
  const { tabs, more } = mobileTabsFor(role, can, modules, vertical, all);
  const salesShown = more.concat(tabs).some((item) => item.id === 'sales');
  const actions = useCreateActions(salesShown && (all || can('shifts.manage')));
  const label = (item: { id: string; labelKey: string }) => t(navLabelKey(item, modules));
  const named = (items: typeof tabs) => items.map((item) => ({ ...item, labelKey: NAVIGATION_CONFIG.some((n) => n.id === item.id) ? navLabelKey(item, modules) : item.labelKey }));

  return (
    <>
      <MobileTopBar title={pageName(pathname, nav, t) ?? brandName(i18n.language)} onAssistant={onAssistant} top={top} />
      <MobileTabBar tabs={named(tabs)} onCreate={actions.length ? () => setSheet('create') : undefined} onMore={() => setSheet('more')} moreOpen={sheet === 'more'} />
      <CreateSheet open={sheet === 'create'} onClose={() => setSheet(null)} actions={actions} />
      <MoreSheet
        open={sheet === 'more'}
        onClose={() => setSheet(null)}
        tenantId={tenantId}
        shopName={shopName}
        sections={more.map((item) => ({ ...item, label: label(item) }))}
        person={person}
        onLock={onLock}
        onLogout={onLogout}
      />
    </>
  );
}
