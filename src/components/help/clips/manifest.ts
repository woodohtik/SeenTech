/**
 * The help clips' list (seen-help-clips-real-task.md §3): public/help-clips/manifest.json, written by
 * scripts/videos/clips.ts. Fetched once, on the first hover, never with the first page; each clip a recording of
 * Seen's own screens, and its steps' lines (i18n keys) with the second each one starts.
 */
export interface ClipStep { capKey: string; at: number }
export interface ClipEntry {
  file: string;
  poster: string;
  /** Seconds. */
  duration: number;
  steps: ClipStep[];
  recordedAt: string;
  appCommit: string;
  watch: string[];
}
export interface ClipManifest { version: number; clips: Record<string, ClipEntry> }

export const CLIPS_URL = '/help-clips/';
export const clipUrl = (file: string): string => `${CLIPS_URL}${file}`;

let pending: Promise<ClipManifest> | null = null;

/** Once for the page's life; a failed fetch is tried again on the next hover. */
export function loadManifest(): Promise<ClipManifest> {
  if (!pending) {
    pending = fetch(clipUrl('manifest.json'))
      .then((r) => { if (!r.ok) throw new Error(`help clips: ${r.status}`); return r.json() as Promise<ClipManifest>; })
      .catch((e) => { pending = null; throw e; });
  }
  return pending;
}

export function loadClip(id: string): Promise<ClipEntry> {
  return loadManifest().then((m) => {
    const c = m.clips[id];
    if (!c) throw new Error(`help clip «${id}» is not in the manifest`);
    return c;
  });
}

const warmed = new Set<string>();
/** The video starts coming while the hover waits its 700 ms (a plain fetch: the browser keeps it for the player). */
export function warmClip(id: string): void {
  loadClip(id).then((c) => {
    if (warmed.has(c.file)) return;
    warmed.add(c.file);
    fetch(clipUrl(c.file)).catch(() => warmed.delete(c.file));
  }).catch(() => undefined);
}

/** The step on screen at time t: the first one until it starts, then the last one begun. */
export function stepIndexAt(steps: ClipStep[], t: number): number {
  let i = 0;
  steps.forEach((s, k) => { if (t >= s.at) i = k; });
  return i;
}

/** How far step i has gone at time t, 0 to 1 (it ends where the next begins, the last one with the clip). */
export function stepProgress(steps: ClipStep[], duration: number, i: number, t: number): number {
  const a = steps[i].at;
  const b = i + 1 < steps.length ? steps[i + 1].at : duration;
  return Math.max(0, Math.min(1, (t - a) / Math.max(b - a, 0.001)));
}

/** «0:10» */
export function clipDurationLabel(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** For tests: forget the fetched list. */
export function resetClipManifest(): void {
  pending = null;
  warmed.clear();
}
