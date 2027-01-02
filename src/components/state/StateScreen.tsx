import React, { useEffect, useRef, useState } from 'react';
import i18n from 'i18next';
import { LogOut } from 'lucide-react';
import { dirOf } from '../../lib/direction';
import { loadScene, readyScene } from './sceneLoader';
import type { SceneName } from './sceneStates';
import './state.css';

export type StateAccount = { email?: string | null; onLogout: () => void; logoutLabel: string };

/**
 * A screen that says one state of the shop (seen-state-screens-task.md): its own shopfront, its name in neon, and the
 * words with their button in a panel over it. The words are drawn first; the scene comes when its file does, and
 * without it the panel stands on ink. Uses no React context: ErrorBoundary shows it when the app itself is broken.
 */
export default function StateScreen({ scene, shopName, title, account, dir = dirOf(), plain = false, peek = false, children, ...rest }: {
  scene: SceneName;
  /** undefined: not known, the sign says «سين». Empty: a shop without a name, the scene of an unfinished account. */
  shopName?: string | null;
  /** The name in the header, when it is not the sign's. */
  title?: string;
  account?: StateAccount;
  dir?: 'rtl' | 'ltr';
  /** An ordinary page under the same header (the pay page), with no scene. Its content stays mounted. */
  plain?: boolean;
  peek?: boolean;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'title'>) {
  const [Scene, setScene] = useState(() => readyScene());
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (Scene || plain) return;
    let alive = true;
    // No network, or an older build's file: the screen is whole without it.
    loadScene().then((S) => { if (alive) setScene(() => S); }, () => undefined);
    return () => { alive = false; };
  }, [Scene, plain]);

  const seen = i18n.t('errors.state.seen') || 'سين';
  const name = shopName === undefined ? seen : (shopName ?? '').trim();
  const shown: SceneName = name ? scene : 'account';
  return (
    <div className="seen-state" dir={dir} data-state-scene={plain ? undefined : shown} data-plain={plain || undefined}>
      {!plain && <div className="seen-state-stage">{Scene && <Scene state={shown} name={name || seen} peek={peek} panel={panel} />}</div>}
      <main ref={panel} className="seen-state-panel" data-state-panel>
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="seen-state-logo" aria-hidden="true" />
            <div className="min-w-0">
              <b className="block font-semibold leading-snug [overflow-wrap:anywhere]"><bdi>{title || name || seen}</bdi></b>
              {account?.email && <bdi dir="ltr" className="block text-[15px] leading-snug text-content-muted [overflow-wrap:anywhere]">{account.email}</bdi>}
            </div>
          </div>
          {account && (
            <button type="button" onClick={account.onLogout} aria-label={account.logoutLabel} title={account.logoutLabel}
              className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-brand hover:bg-surface-muted focus-visible:outline-3 focus-visible:outline-brand">
              <LogOut size={24} aria-hidden="true" className="ltr:-scale-x-100" />
            </button>
          )}
        </header>
        <div className="seen-state-body" {...rest}>{children}</div>
      </main>
    </div>
  );
}
