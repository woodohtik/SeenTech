// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-legal-final-decisions-2026-12-07.md, phase 1 (the four policies), on top of
// seen-readiness-fixes-task.md P5 (PLATFORM-01).
const lang = vi.hoisted(() => ({ value: 'ar' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: lang.value, changeLanguage: () => {} } }) }));

import LegalPage from './LegalPage';
import { LEGAL_DOCUMENTS, LEGAL_KINDS, PRIVACY } from '../legal/legalDocuments';
import { LEGAL_CHROME } from '../legal/legalChrome';
import { BUSINESS_INFO } from '../constants/businessInfo';
import { CONSENT_KEY } from '../lib/consent';

afterEach(() => { cleanup(); localStorage.clear(); });

describe('the legal pages', () => {
  it.each(['ar', 'en', 'ur'] as const)('in %s, each of the four shows its title and its version, and no draft line: the texts are published', (l) => {
    lang.value = l;
    for (const kind of LEGAL_KINDS) {
      render(<LegalPage kind={kind} />);
      const doc = LEGAL_DOCUMENTS[kind][l];
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(doc.title);
      expect(document.querySelector('[data-legal-draft]')).toBeNull();
      expect(document.body.textContent).not.toContain(LEGAL_CHROME[l].draft);
      expect(document.body.textContent).toContain('2026-12-07');
      expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(doc.sections.map((s) => s.heading));
      expect(document.body.textContent).not.toMatch(/معتمد من|approved by ZATCA|\*\*|\[|\]/);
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
    expect(providers).toHaveLength(10);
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

  it('the privacy policy names the processors and how to ask for deletion or export', () => {
    const text = JSON.stringify(PRIVACY.ar);
    for (const name of ['Supabase', 'Vercel', 'Firebase', 'Sentry', 'Upstash', 'OpenStreetMap']) expect(text).toContain(name);
    expect(text).toMatch(/حذف/);
    expect(text).toMatch(/تصدير/);
  });
});
