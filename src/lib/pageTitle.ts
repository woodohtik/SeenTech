import { useEffect } from 'react';

/**
 * The browser tab's title for each page (seen-full-live-test-2026-12-13-task.md, ت15): «الطلبات | سين», «طلب جديد | سين».
 * After signing in the tab kept «تسجيل الدخول | سين» on every page. A section takes its name in the sidebar; the pages
 * inside a section, or outside the sidebar, take their own. An unknown page: the brand alone.
 */
const OWN: [RegExp, string][] = [
  [/^\/orders\/new\/?$/, 'page_titles.new_order'],
  [/^\/customers\/new\/?$/, 'page_titles.new_customer'],
  [/^\/customers\/[^/]+\/edit\/?$/, 'page_titles.edit_customer'],
  [/^\/start\/?$/, 'start.title'],
  [/^\/my-work\/?$/, 'page_titles.my_work'],
  [/^\/quotes\/?$/, 'page_titles.quotes'],
  [/^\/referral\/?$/, 'page_titles.referral'],
  [/^\/403\/?$/, 'page_titles.forbidden'],
];

const BRAND: Record<string, string> = { ar: 'سين', ur: 'سین' };

/** The page's own name, without the brand: the phone's top bar (seen-mobile-first-task.md). Null for an unknown page. */
export function pageName(pathname: string, nav: readonly { to: string; label: string }[], t: (key: string) => string): string | null {
  const own = OWN.find(([re]) => re.test(pathname));
  const section = own ? null : [...nav]
    .filter((n) => n.to !== '/' && (pathname === n.to || pathname.startsWith(`${n.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
  return (own ? t(own[1]) : section?.label) ?? null;
}

export const brandName = (lang: string) => BRAND[lang.slice(0, 2)] ?? 'Seen';

export function pageTitle(pathname: string, nav: readonly { to: string; label: string }[], t: (key: string) => string, lang: string): string {
  const name = pageName(pathname, nav, t);
  return name ? `${name} | ${brandName(lang)}` : brandName(lang);
}

/** Puts the title on the tab while the page is open. */
export function usePageTitle(title: string): void {
  useEffect(() => { document.title = title; }, [title]);
}
