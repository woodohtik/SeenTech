/**
 * The visitor's choice about what the site may keep in the browser, in one place
 * (seen-trust-compliance-task.md, phase 3; decision 17 of 7 December 2026).
 *
 * Today Seen keeps only what it needs to work, so the notice is a short honest
 * line with «تمام». The day a measurement or marketing tool is added to
 * OPTIONAL_TOOLS, the same notice becomes the full one (accept all, refuse the
 * optional, customise) by itself, and the tool loads only through
 * loadOptionalTool(), after a yes for its category.
 */
export type ConsentCategory = 'necessary' | 'analytics' | 'marketing';
export type OptionalCategory = Exclude<ConsentCategory, 'necessary'>;
export type ConsentChoice = { analytics: boolean; marketing: boolean };
type Stored = { version: string; at: string; choice: ConsentChoice };

export const CONSENT_KEY = 'seen_consent';
/** Change it when the categories or the tools change: the notice is shown again. */
export const CONSENT_VERSION = '2026-12-07';

/** The optional tools that are switched on. Empty today: nothing is measured, nothing is advertised. */
export const OPTIONAL_TOOLS: Array<{ name: string; category: OptionalCategory; src: string }> = [];
export const hasOptionalTools = (): boolean => OPTIONAL_TOOLS.length > 0;

const listeners = new Set<(choice: ConsentChoice | null) => void>();

function read(): Stored | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Stored;
    return v && v.version === CONSENT_VERSION && v.choice ? v : null;
  } catch {
    return null;
  }
}

/** The choice made for this version, or null when the visitor has not chosen yet. */
export const getConsent = (): ConsentChoice | null => read()?.choice ?? null;

export function hasConsent(category: ConsentCategory): boolean {
  if (category === 'necessary') return true;
  return getConsent()?.[category] === true;
}

export function setConsent(choice: ConsentChoice): void {
  const stored: Stored = { version: CONSENT_VERSION, at: new Date().toISOString(), choice };
  try { localStorage.setItem(CONSENT_KEY, JSON.stringify(stored)); } catch { /* private mode: the notice shows again next visit */ }
  for (const cb of listeners) cb(choice);
  for (const tool of OPTIONAL_TOOLS) loadOptionalTool(tool.name, tool.category);
}

export function onConsentChange(cb: (choice: ConsentChoice | null) => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** «إعدادات الكوكيز» under a public page: ask the notice to open again. */
const OPEN_EVENT = 'seen:consent-open';
export const openConsentSettings = (): void => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_EVENT)); };
export function onOpenConsentSettings(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}

/**
 * The only way a measurement or marketing script reaches the page. It does
 * nothing without a yes for the tool's category.
 */
export function loadOptionalTool(name: string, category: OptionalCategory): boolean {
  if (typeof document === 'undefined' || !hasConsent(category)) return false;
  const tool = OPTIONAL_TOOLS.find((t) => t.name === name && t.category === category);
  if (!tool) return false;
  const id = `seen-tool-${name}`;
  if (document.getElementById(id)) return true;
  const el = document.createElement('script');
  el.id = id;
  el.async = true;
  el.src = tool.src;
  document.head.appendChild(el);
  return true;
}
