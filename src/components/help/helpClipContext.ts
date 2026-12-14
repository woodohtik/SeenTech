import { createContext, useContext } from 'react';
import type { ClipId } from './helpClips';

/**
 * What a section, a button or a page's head needs from the help clips (seen-help-clips-task.md, phase 1).
 * A file of its own, so they import this alone: the host, the player and the scenes stay out of their code.
 */
export type ClipMode = 'pop' | 'sheet' | 'big';

export interface HelpClipHostApi {
  open: { id: ClipId; mode: ClipMode } | null;
  /** The clip of the page as it is (the «▶ شاهد الشرح» in its head), if this person can see it. */
  pageClip: ClipId | null;
  allowed: (id: ClipId) => boolean;
  badge: (id: ClipId) => boolean;
  hoverStart: (id: ClipId, el: HTMLElement, dragging: boolean) => void;
  hoverEnd: (id: ClipId) => void;
  press: (id: ClipId) => void;
  openNow: (id: ClipId, el: HTMLElement | null, mode: ClipMode) => void;
  close: () => void;
  popEnter: () => void;
  popLeave: () => void;
  looped: (id: ClipId) => void;
}

export interface HelpClipSettings {
  enabled: boolean;
  setEnabled: (on: boolean) => void;
  resetAll: () => void;
}

export const HostContext = createContext<HelpClipHostApi | null>(null);
export const SettingsContext = createContext<HelpClipSettings | null>(null);

/** null outside the app's frame (the platform's pages, the public ones): then no clips at all. */
export const useHelpClipHost = () => useContext(HostContext);
export const useHelpClipSettings = () => useContext(SettingsContext);
