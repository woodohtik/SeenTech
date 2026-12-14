// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { pageName, pageTitle, usePageTitle } from './pageTitle';

// seen-full-live-test-2026-12-13-task.md, ت15: after signing in, the tab still said «تسجيل الدخول | سين» on every page.
// Each page now names the tab: «الطلبات | سين», «طلب جديد | سين», ...
const t = (k: string) => ({ 'page_titles.new_order': 'طلب جديد', 'page_titles.edit_customer': 'تعديل بيانات العميل', 'start.title': 'الوصول السريع' } as Record<string, string>)[k] ?? k;
const nav = [{ to: '/dashboard', label: 'الرئيسية' }, { to: '/orders', label: 'الطلبات' }, { to: '/customers', label: 'العملاء' }, { to: '/settings', label: 'الإعدادات' }];

describe('the tab title', () => {
  it('a section takes its name in the sidebar', () => {
    expect(pageTitle('/orders', nav, t, 'ar')).toBe('الطلبات | سين');
    expect(pageTitle('/settings', nav, t, 'ar')).toBe('الإعدادات | سين');
  });
  it('a page inside a section takes its own name', () => {
    expect(pageTitle('/orders/new', nav, t, 'ar')).toBe('طلب جديد | سين');
    expect(pageTitle('/customers/c1/edit', nav, t, 'ar')).toBe('تعديل بيانات العميل | سين');
    expect(pageTitle('/start', nav, t, 'ar')).toBe('الوصول السريع | سين');
  });
  it('the brand follows the language, and stands alone for an unknown page', () => {
    expect(pageTitle('/orders', nav, t, 'en')).toBe('الطلبات | Seen');
    expect(pageTitle('/nowhere', nav, t, 'ar')).toBe('سين');
  });
  it('the hook puts it on the tab', () => {
    function P() { usePageTitle('الطلبات | سين'); return null; }
    render(<P />);
    expect(document.title).toBe('الطلبات | سين');
    cleanup();
  });
  it('the layout names every page it holds', () => {
    expect(readFileSync('src/components/Layout.tsx', 'utf8')).toMatch(/usePageTitle\(pageTitle\(location\.pathname, navItems/);
  });
});
afterEach(cleanup);

// seen-mobile-first-task.md, rule 2: the phone's top bar shows the page's name alone.
describe('the page name', () => {
  it('without the brand; null where the page is unknown', () => {
    expect(pageName('/orders', nav, t)).toBe('الطلبات');
    expect(pageName('/orders/new', nav, t)).toBe('طلب جديد');
    expect(pageName('/nowhere', nav, t)).toBeNull();
    expect(pageTitle('/orders', nav, t, 'ar')).toBe(`${pageName('/orders', nav, t)} | سين`);
  });
});
