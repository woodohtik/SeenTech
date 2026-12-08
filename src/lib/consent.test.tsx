// @vitest-environment jsdom
import React from 'react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// seen-trust-compliance-task.md, phase 3; decision 17 of 7 December 2026.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar', changeLanguage: () => {} } }) }));

import ConsentBanner from '../components/public/ConsentBanner';
import { CONSENT_KEY, CONSENT_VERSION, OPTIONAL_TOOLS, getConsent, hasConsent, loadOptionalTool, onConsentChange, openConsentSettings, setConsent } from './consent';

afterEach(() => { cleanup(); localStorage.clear(); OPTIONAL_TOOLS.length = 0; document.head.querySelectorAll('script[id^="seen-tool-"]').forEach((s) => s.remove()); });

const NOTICE = 'إشعار التخزين في المتصفح';

describe('the choice about browser storage', () => {
  it('today no optional tool is switched on', () => {
    expect(OPTIONAL_TOOLS).toEqual([]);
  });

  it('what is necessary needs no yes; what is optional is off until one is given', () => {
    expect(getConsent()).toBeNull();
    expect(hasConsent('necessary')).toBe(true);
    expect(hasConsent('analytics')).toBe(false);
    const heard: unknown[] = [];
    const off = onConsentChange((c) => heard.push(c));
    setConsent({ analytics: true, marketing: false });
    off();
    expect(hasConsent('analytics')).toBe(true);
    expect(hasConsent('marketing')).toBe(false);
    expect(heard).toEqual([{ analytics: true, marketing: false }]);
    expect(JSON.parse(localStorage.getItem(CONSENT_KEY)!).version).toBe(CONSENT_VERSION);
  });

  it('a choice made for an older version is asked again', () => {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ version: '2020-01-01', at: 'x', choice: { analytics: true, marketing: true } }));
    expect(getConsent()).toBeNull();
    localStorage.setItem(CONSENT_KEY, 'not json');
    expect(getConsent()).toBeNull();
  });

  it('a tool loads only through loadOptionalTool, and only after a yes for its category', () => {
    OPTIONAL_TOOLS.push({ name: 'fake', category: 'analytics', src: 'https://tool.test/fake.js' });
    expect(loadOptionalTool('fake', 'analytics')).toBe(false);
    setConsent({ analytics: false, marketing: true });
    expect(document.getElementById('seen-tool-fake')).toBeNull();
    setConsent({ analytics: true, marketing: false });
    expect(document.getElementById('seen-tool-fake')?.getAttribute('src')).toBe('https://tool.test/fake.js');
    expect(loadOptionalTool('unknown', 'analytics')).toBe(false);
  });

  it('no tracking script is written into a page or the code outside that one function', () => {
    const root = path.resolve(__dirname, '../..');
    const TRACKERS = /googletagmanager\.com|google-analytics\.com|connect\.facebook\.net|sc-static\.net|mixpanel\.com\/lib|clarity\.ms|hotjar\.com/;
    const files: string[] = [path.join(root, 'index.html')];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name);
        if (statSync(full).isDirectory()) { if (name !== 'node_modules' && name !== 'graphify-out') walk(full); }
        else if (/\.(tsx?|html|js)$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(full);
      }
    };
    walk(path.join(root, 'src'));
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      const scripts = source.match(/<script[^>]*src=["'][^"']+["']|createElement\(['"]script['"]\)[\s\S]{0,400}/g) ?? [];
      for (const s of scripts) expect(TRACKERS.test(s), `${path.relative(root, file)} loads a tracker outside loadOptionalTool`).toBe(false);
    }
  });
});

describe('the storage notice', () => {
  it('with no optional tool: one honest line, «تمام» and «التفاصيل», and it does not come back after the choice', () => {
    render(<ConsentBanner />);
    const notice = screen.getByRole('region', { name: NOTICE });
    expect(notice.textContent).toContain('نستخدم تخزيناً ضرورياً فقط لتشغيل الموقع: الدخول والإعدادات. لا نتتبّعك ولا نعرض إعلانات.');
    expect(screen.getByRole('link', { name: 'التفاصيل' }).getAttribute('href')).toBe('/cookies');
    expect(screen.queryByRole('button', { name: 'قبول الكل' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'تمام' }));
    expect(screen.queryByRole('region', { name: NOTICE })).toBeNull();
    expect(getConsent()).toEqual({ analytics: false, marketing: false });
    cleanup();
    render(<ConsentBanner />);
    expect(screen.queryByRole('region', { name: NOTICE })).toBeNull();
  });

  it('«إعدادات الكوكيز» opens it again', () => {
    setConsent({ analytics: false, marketing: false });
    render(<ConsentBanner />);
    expect(screen.queryByRole('region', { name: NOTICE })).toBeNull();
    fireEvent(window, new Event('seen:consent-open'));
    expect(screen.getByRole('region', { name: NOTICE })).toBeTruthy();
    cleanup();
    render(<ConsentBanner />);
    act(() => openConsentSettings());
    expect(screen.queryByRole('region', { name: NOTICE })).toBeTruthy();
  });

  it('with an optional tool it asks: accept and refuse look the same, every switch starts off, and refusing loads nothing', () => {
    OPTIONAL_TOOLS.push({ name: 'fake', category: 'marketing', src: 'https://tool.test/fake.js' });
    render(<ConsentBanner />);
    expect(screen.getByRole('region', { name: NOTICE }).textContent).toContain('نستخدم تخزيناً ضرورياً لتشغيل الموقع، ونطلب إذنك لأدوات القياس والتسويق.');
    const accept = screen.getByRole('button', { name: 'قبول الكل' });
    const refuse = screen.getByRole('button', { name: 'رفض غير الضروري' });
    expect(refuse.className).toBe(accept.className);
    const customise = screen.getByRole('button', { name: 'تخصيص' });
    fireEvent.click(customise);
    for (const box of screen.getAllByRole('checkbox')) expect((box as HTMLInputElement).checked).toBe(false);
    fireEvent.keyDown(screen.getByRole('region', { name: NOTICE }), { key: 'Escape' });
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(document.activeElement).toBe(customise);
    fireEvent.click(refuse);
    expect(document.getElementById('seen-tool-fake')).toBeNull();
    act(() => openConsentSettings());
    fireEvent.click(screen.getByRole('button', { name: 'قبول الكل' }));
    expect(document.getElementById('seen-tool-fake')).not.toBeNull();
  });
});
