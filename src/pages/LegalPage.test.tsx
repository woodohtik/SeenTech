// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-legal-final-decisions-2026-12-07.md, phase 1 (the four policies), on top of
// seen-readiness-fixes-task.md P5 (PLATFORM-01).
const lang = vi.hoisted(() => ({ value: 'ar' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: lang.value, changeLanguage: () => {} } }) }));
const whatsapp = vi.hoisted(() => ({ open: vi.fn(() => true) }));
vi.mock('../utils/whatsapp', async (load) => ({ ...(await load<typeof import('../utils/whatsapp')>()), openWhatsApp: whatsapp.open }));

import LegalPage from './LegalPage';
import { LEGAL_DOCUMENTS, LEGAL_KINDS, PRIVACY } from '../legal/legalDocuments';
import { LEGAL_CHROME } from '../legal/legalChrome';
import { BUSINESS_INFO } from '../constants/businessInfo';
import { CONSENT_KEY } from '../lib/consent';

afterEach(() => { cleanup(); localStorage.clear(); });

/** What the page says: its text without its stylesheets (the site's header brings one: src/site/siteChrome.ts). */
function pageText(): string {
  const copy = document.body.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('style').forEach((s) => s.remove());
  return copy.textContent ?? '';
}

describe('the legal pages', () => {
  it.each(['ar', 'en', 'ur'] as const)('in %s, each of the four shows its title and its version, and no draft line: the texts are published', (l) => {
    lang.value = l;
    for (const kind of LEGAL_KINDS) {
      render(<LegalPage kind={kind} />);
      const doc = LEGAL_DOCUMENTS[kind][l];
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(doc.title);
      expect(document.querySelector('[data-legal-draft]')).toBeNull();
      expect(pageText()).not.toContain(LEGAL_CHROME[l].draft);
      expect(pageText()).toContain(doc.version);
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(doc.sections.map((s) => s.heading));
      expect(pageText()).not.toMatch(/معتمد من|approved by ZATCA|\*\*|\[|\]/);
      expect(document.title).toContain(doc.title);
      expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(LEGAL_CHROME[l].description[kind]);
      cleanup();
    }
  });

  it('a translated page says at its top that the Arabic is the one that counts; the Arabic page does not', () => {
    for (const l of ['en', 'ur'] as const) {
      lang.value = l;
      render(<LegalPage kind="terms" />);
      const note = document.querySelector('[data-legal-translation]');
      expect(note?.textContent).toContain(LEGAL_CHROME[l].translation);
      expect(note?.querySelector('a')?.getAttribute('href')).toBe('?lang=ar');
      cleanup();
    }
    lang.value = 'ar';
    render(<LegalPage kind="terms" />);
    expect(document.querySelector('[data-legal-translation]')).toBeNull();
  });

  it('a table has real column headings and scrolls sideways in its own box', () => {
    lang.value = 'ar';
    render(<LegalPage kind="privacy" />);
    const tables = screen.getAllByRole('table');
    expect(tables).toHaveLength(3);
    for (const table of tables) {
      const heads = within(table).getAllByRole('columnheader');
      expect(heads.length).toBeGreaterThan(1);
      for (const th of heads) expect(th.getAttribute('scope')).toBe('col');
      const box = table.parentElement!;
      expect(box.className).toContain('overflow-x-auto');
      expect(box.getAttribute('tabindex')).toBe('0');
      expect(box.getAttribute('aria-label')).toBeTruthy();
    }
    const providers = within(tables[2]).getAllByRole('row');
    expect(providers[0].textContent).toBe(['المزوّد', 'الوظيفة', 'ما يصله', 'مكان المعالجة'].join(''));
    expect(providers).toHaveLength(11); // with Google (Sheets), seen-leads-sheet-crm-task.md (Q5)
    cleanup();
    render(<LegalPage kind="cookies" />);
    expect(screen.getAllByRole('table')).toHaveLength(1);
  });

  it('the list of headings at the top leads to each section', () => {
    lang.value = 'ar';
    render(<LegalPage kind="refund" />);
    const toc = screen.getByRole('navigation', { name: LEGAL_CHROME.ar.contents });
    const links = within(toc).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(LEGAL_DOCUMENTS.refund.ar.sections.map((s) => s.heading));
    for (const a of links) expect(document.querySelector(a.getAttribute('href')!)?.querySelector('h2')?.textContent).toBe(a.textContent);
    expect(screen.getByRole('button', { name: LEGAL_CHROME.ar.print })).toBeTruthy();
  });

  it('under the page: who is behind Seen, the four policies and the cookie settings', () => {
    lang.value = 'ar';
    render(<LegalPage kind="cookies" />);
    const footer = document.querySelector('[data-business-footer]') as HTMLElement;
    expect(footer.textContent).toContain(BUSINESS_INFO.legalName.ar);
    expect(footer.textContent).toContain(`الرقم الوطني الموحد: ${BUSINESS_INFO.unifiedNumber}`);
    expect(footer.textContent).not.toMatch(/الرقم الضريبي|توثيق المتجر|غير متوفر|null/);
    expect(within(footer).getAllByRole('link').map((a) => a.getAttribute('href')).filter((h) => h?.startsWith('/'))).toEqual(['/privacy', '/terms', '/refund', '/cookies']);
    expect(within(footer).getByRole('button', { name: 'إعدادات الكوكيز' })).toBeTruthy();
  });

  it('the storage notice shows on the first visit, and not after the choice', () => {
    lang.value = 'ar';
    render(<LegalPage kind="privacy" />);
    expect(screen.getByRole('region', { name: 'إشعار التخزين في المتصفح' })).toBeTruthy();
    cleanup();
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: '2026-12-07', at: 'x', choice: { analytics: false, marketing: false } }));
    render(<LegalPage kind="privacy" />);
    expect(screen.queryByRole('region', { name: 'إشعار التخزين في المتصفح' })).toBeNull();
  });

  // seen-site-chrome-unify-task.md, phases 3 and 4: the site's header and footer, and the look of the blog's articles.
  it("the site's header and footer, once each, as on every other page", () => {
    lang.value = 'ar';
    render(<LegalPage kind="terms" />);
    expect(document.querySelectorAll('[data-site-header]')).toHaveLength(1);
    expect(document.querySelectorAll('[data-site-footer]')).toHaveLength(1);
    const header = document.querySelector('[data-site-header]') as HTMLElement;
    expect(within(header).getByRole('link', { name: 'المدونة' }).getAttribute('href')).toBe('/blog/');
    expect(header.querySelector('.sc-logo')!.getAttribute('href')).toBe('/');
    expect(header.querySelector('[aria-current]')).toBeNull();
    // The page's own floating buttons are gone: the language and print sit in the bar at the top.
    expect(screen.getAllByRole('button', { name: LEGAL_CHROME.ar.print })).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: LEGAL_CHROME.ar.trail }).textContent).toContain(LEGAL_DOCUMENTS.terms.ar.title);
  });

  it('«إعدادات الكوكيز» in the footer opens the storage settings again', () => {
    lang.value = 'ar';
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: '2026-12-07', at: 'x', choice: { analytics: false, marketing: false } }));
    render(<LegalPage kind="cookies" />);
    expect(screen.queryByRole('region', { name: 'إشعار التخزين في المتصفح' })).toBeNull();
    const footer = document.querySelector('[data-site-footer]') as HTMLElement;
    act(() => { within(footer).getByRole('button', { name: 'إعدادات الكوكيز' }).click(); });
    expect(screen.getByRole('region', { name: 'إشعار التخزين في المتصفح' })).toBeTruthy();
  });

  it("the support number in the footer opens WhatsApp through the app's one way to it", () => {
    lang.value = 'ar';
    render(<LegalPage kind="privacy" />);
    const link = document.querySelector<HTMLAnchorElement>('[data-site-footer] a[data-whatsapp]')!;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(whatsapp.open).toHaveBeenCalledWith(expect.objectContaining({ phone: link.textContent, kind: 'internal' }));
  });

  it('the headings at the side: a link to each section, numbered as the sections are', () => {
    lang.value = 'ar';
    render(<LegalPage kind="privacy" />);
    const toc = screen.getByRole('navigation', { name: LEGAL_CHROME.ar.contents });
    const links = within(toc).getAllByRole('link');
    expect(links).toHaveLength(LEGAL_DOCUMENTS.privacy.ar.sections.length);
    links.forEach((a, i) => expect(a.getAttribute('href')).toBe(`#s-${i + 1}`));
    expect(toc.closest('details')!.hasAttribute('open')).toBe(true);
    // The length: sections and minutes at 200 words a minute.
    expect(pageText()).toMatch(new RegExp(`${LEGAL_DOCUMENTS.privacy.ar.sections.length} قسم · قراءة \\d+ دقائق`));
  });

  it('in English the header reads left to right, in English, and the page too', () => {
    lang.value = 'en';
    render(<LegalPage kind="privacy" />);
    const header = document.querySelector('[data-site-header]') as HTMLElement;
    expect(header.getAttribute('dir')).toBe('ltr');
    expect(header.getAttribute('lang')).toBe('en');
    expect(within(header).getByRole('link', { name: 'Blog' })).toBeTruthy();
    expect(document.querySelector('[data-legal-page]')!.closest('[dir]')!.getAttribute('dir')).toBe('ltr');
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('the privacy policy names the processors and how to ask for deletion or export', () => {
    const text = JSON.stringify(PRIVACY.ar);
    for (const name of ['Supabase', 'Vercel', 'Firebase', 'Sentry', 'Upstash', 'OpenStreetMap']) expect(text).toContain(name);
    expect(text).toMatch(/حذف/);
    expect(text).toMatch(/تصدير/);
  });
});
