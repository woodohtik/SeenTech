/**
 * The help clips' one place (seen-help-clips-task.md, phase 1): which clip is open, the
 * person's settings, and the rules that keep the clips out of the way.
 *   - hover: opens after 700 ms, closes 250 ms after the mouse leaves (unless it went onto the clip)
 *   - a press on the element means no clip; nor while the guided tour runs, over an open
 *     window, or while dragging
 *   - after two whole plays it no longer opens on hover (a ▶ instead); «لا تظهر عند التمرير»
 *     and the switch in «تفضيلاتي» turn it off
 * The clip itself (the player, the list of clips, the video) comes on the first hover, apart from the page's code.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useVerticalConfig } from '../../hooks/useVerticalConfig';
import { isTourRunning } from '../../lib/tourEvents';
import { isPosOn } from '../sales/salesSections';
import { canSeeClip, clipForPath, clipTitleKey, helpClip, type ClipId } from './helpClips';
import { warmClip } from './clips/manifest';
import { HostContext, SettingsContext, type ClipMode, type HelpClipHostApi, type HelpClipSettings } from './helpClipContext';
import { readPrefs, writePrefs, type HelpClipPrefs } from './helpClipPrefs';

const HelpClipPopover = React.lazy(() => import('./HelpClipPopover'));
const HelpClipModal = React.lazy(() => import('./HelpClipModal'));

export const OPEN_DELAY_MS = 700;
export const CLOSE_DELAY_MS = 250;
const WATCHED_PLAYS = 2;

export { useHelpClipHost, useHelpClipSettings, type ClipMode, type HelpClipHostApi } from './helpClipContext';

const blocked = () => isTourRunning() || !!document.querySelector('[role="dialog"][aria-modal="true"]');
const preload = (id: ClipId) => {
  warmClip(id);
  import('./HelpClipPopover').catch(() => undefined);
};

export function HelpClipHost({ userId, can, children }: { userId?: string | null; can: (key: string) => boolean; children: React.ReactNode }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { modules } = useVerticalConfig();
  const posOn = isPosOn(modules);
  const pageClip = clipForPath(pathname);
  const [prefs, setPrefsState] = useState<HelpClipPrefs>(() => readPrefs(userId));
  const [open, setOpen] = useState<{ id: ClipId; mode: ClipMode; el: HTMLElement | null } | null>(null);
  const prefsRef = useRef(prefs);
  const openRef = useRef(open);
  prefsRef.current = prefs;
  openRef.current = open;
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const pressed = useRef(new Set<ClipId>());

  useEffect(() => { setPrefsState(readPrefs(userId)); }, [userId]);
  useEffect(() => () => { window.clearTimeout(openTimer.current); window.clearTimeout(closeTimer.current); }, []);

  const setPrefs = useCallback((next: (p: HelpClipPrefs) => HelpClipPrefs) => {
    const value = next(prefsRef.current);
    prefsRef.current = value;
    setPrefsState(value);
    writePrefs(userId, value);
  }, [userId]);

  const allowed = useCallback((id: ClipId) => canSeeClip(helpClip(id), can, posOn), [can, posOn]);
  const quiet = (p: HelpClipPrefs, id: ClipId) => !!p.off[id] || (p.plays[id] ?? 0) >= WATCHED_PLAYS;

  const close = useCallback(() => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    setOpen(null);
  }, []);

  const api = useMemo<HelpClipHostApi>(() => ({
    open: open && { id: open.id, mode: open.mode },
    pageClip: pageClip && allowed(pageClip) ? pageClip : null,
    allowed,
    badge: (id) => prefs.enabled && allowed(id) && quiet(prefs, id),
    hoverStart: (id, el, dragging) => {
      if (!allowed(id)) return;
      preload(id);
      const now = openRef.current;
      if (now?.id === id && now.mode === 'pop') { window.clearTimeout(closeTimer.current); return; }
      const p = prefsRef.current;
      if (dragging || pressed.current.has(id) || !p.enabled || quiet(p, id)) return;
      window.clearTimeout(openTimer.current);
      openTimer.current = window.setTimeout(() => {
        if (!blocked()) setOpen({ id, mode: 'pop', el });
      }, OPEN_DELAY_MS);
    },
    hoverEnd: (id) => {
      pressed.current.delete(id);
      window.clearTimeout(openTimer.current);
      const now = openRef.current;
      if (now?.id === id && now.mode === 'pop') closeTimer.current = window.setTimeout(close, CLOSE_DELAY_MS);
    },
    press: (id) => {
      pressed.current.add(id);
      window.clearTimeout(openTimer.current);
      if (openRef.current?.id === id && openRef.current.mode === 'pop') close();
    },
    openNow: (id, el, mode) => {
      if (!allowed(id)) return;
      preload(id);
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
      setOpen({ id, mode, el });
    },
    close,
    popEnter: () => window.clearTimeout(closeTimer.current),
    popLeave: () => {
      if (openRef.current?.mode === 'pop') closeTimer.current = window.setTimeout(close, CLOSE_DELAY_MS);
    },
    looped: (id) => setPrefs((p) => ({ ...p, plays: { ...p.plays, [id]: (p.plays[id] ?? 0) + 1 } })),
  }), [open, pageClip, allowed, prefs, close, setPrefs]);

  const settings = useMemo<HelpClipSettings>(() => ({
    enabled: prefs.enabled,
    setEnabled: (on) => setPrefs((p) => ({ ...p, enabled: on })),
    resetAll: () => setPrefs((p) => ({ ...p, plays: {}, off: {} })),
  }), [prefs.enabled, setPrefs]);

  // Esc closes; a new page closes a clip that was hovering over the old one.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);
  useEffect(() => { if (openRef.current?.mode === 'pop') close(); }, [pathname, close]);

  const title = open ? t(clipTitleKey(open.id, modules)) : '';
  return (
    <HostContext.Provider value={api}>
      <SettingsContext.Provider value={settings}>
        {children}
        {open && (
          <React.Suspense fallback={null}>
            {open.mode === 'pop' ? (
              <HelpClipPopover
                id={open.id}
                title={title}
                el={open.el}
                off={!!prefs.off[open.id]}
                onOff={(on) => setPrefs((p) => {
                  const off = { ...p.off };
                  if (on) off[open.id] = true; else delete off[open.id];
                  return { ...p, off };
                })}
                onEnter={api.popEnter}
                onLeave={api.popLeave}
                onLoop={() => api.looped(open.id)}
                onExpand={() => setOpen({ ...open, mode: 'big' })}
                onClose={close}
              />
            ) : (
              <HelpClipModal id={open.id} title={title} sheet={open.mode === 'sheet'} onLoop={() => api.looped(open.id)} onClose={close} />
            )}
          </React.Suspense>
        )}
      </SettingsContext.Provider>
    </HostContext.Provider>
  );
}
