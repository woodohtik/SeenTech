import i18n from 'i18next';

/**
 * Right-to-left or not, on its own (seen-readings-design-task.md): direction.ts
 * re-exports it, and PriceDisplay reads it from here, so a test that mocks
 * direction.ts (its hook) still renders an amount.
 */

/** Languages written right-to-left. Arabic AND Urdu. */
export const RTL_LANGS: readonly string[] = ['ar', 'ur', 'fa', 'he'];

/** True when the given language (defaults to the active one, then Arabic, direction.ts's DEFAULT_LANG) is right-to-left. */
export function isRtlLang(lang?: string | null): boolean {
  const base = String(lang ?? i18n.language ?? 'ar')
    .toLowerCase()
    .split(/[-_]/)[0];
  return RTL_LANGS.includes(base);
}
