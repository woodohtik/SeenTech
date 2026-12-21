/**
 * A person's help-clip settings, on this device (seen-help-clips-task.md, phase 1):
 * `seen.helpClips.<userId>` = { enabled, plays, off }.
 *   enabled  the switch in «تفضيلاتي»: clips on hover at all
 *   plays    whole plays of each clip; after two it no longer opens on hover (a ▶ instead)
 *   off      «لا تظهر عند التمرير», clip by clip
 * Every read and write is inside try/catch: a private window or a full storage only
 * means the clips start over, never that the page breaks.
 */
export interface HelpClipPrefs {
  enabled: boolean;
  plays: Record<string, number>;
  off: Record<string, true>;
}

export const DEFAULT_PREFS: HelpClipPrefs = Object.freeze({ enabled: true, plays: {}, off: {} }) as HelpClipPrefs;

export const prefsKey = (userId?: string | null): string => `seen.helpClips.${userId || 'anon'}`;

export function readPrefs(userId?: string | null): HelpClipPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(prefsKey(userId)) || 'null');
    if (!raw || typeof raw !== 'object') return { enabled: true, plays: {}, off: {} };
    const plays: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw.plays ?? {})) if (typeof v === 'number' && v >= 0) plays[k] = v;
    const off: Record<string, true> = {};
    for (const [k, v] of Object.entries(raw.off ?? {})) if (v === true) off[k] = true;
    return { enabled: raw.enabled !== false, plays, off };
  } catch {
    return { enabled: true, plays: {}, off: {} };
  }
}

export function writePrefs(userId: string | null | undefined, prefs: HelpClipPrefs): void {
  try {
    localStorage.setItem(prefsKey(userId), JSON.stringify(prefs));
  } catch {
    /* storage refused: the setting lasts this visit only */
  }
}
