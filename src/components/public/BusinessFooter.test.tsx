// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' } }) }));
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: vi.fn() }));
vi.mock('../../lib/consent', () => ({ openConsentSettings: vi.fn() }));

import BusinessFooter from './BusinessFooter';
import { openConsentSettings } from '../../lib/consent';
import { BUSINESS_INFO } from '../../constants/businessInfo';

afterEach(cleanup);

describe('the business under every public page', () => {
  it('names the company and links the four policies', () => {
    render(<BusinessFooter />);
    expect(document.body.textContent).toContain(BUSINESS_INFO.legalName.ar);
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(expect.arrayContaining(['/privacy', '/terms', '/refund', '/cookies']));
  });

  // The layout guard (e2e/golden/zz-layout-guard.spec.ts) refuses a target under
  // 24px: these were 14px and 23px tall on the partner's login page (CI, 8 December 2026).
  it('every link and button is tall enough to press', () => {
    render(<BusinessFooter />);
    const targets = [...screen.getAllByRole('link'), ...screen.getAllByRole('button')];
    expect(targets.length).toBeGreaterThanOrEqual(7);
    for (const el of targets) {
      expect(el.className, el.textContent || '').toContain('inline-flex');
      expect(el.className, el.textContent || '').toContain('min-h-11');
    }
  });

  it('is headed by the name alone', () => {
    render(<BusinessFooter />);
    expect(document.querySelector('[data-business-footer] p')!.textContent).toBe('شركة سين تكنولوجي');
  });
});

// seen-home-order-login-polish-task.md, phase 6, decision 5: the two sign-in pages.
describe('compact: one line of links under a sign-in page', () => {
  it('the privacy policy, the terms and «إعدادات الكوكيز», in a new tab, and nothing of the business', () => {
    render(<BusinessFooter compact newTab />);
    const nav = screen.getByRole('navigation', { name: 'السياسات' });
    expect(nav.hasAttribute('data-policy-links')).toBe(true);
    const links = screen.getAllByRole('link');
    expect(links.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target')])).toEqual([
      ['سياسة الخصوصية', '/privacy', '_blank'],
      ['شروط الاستخدام', '/terms', '_blank'],
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'إعدادات الكوكيز' }));
    expect(openConsentSettings).toHaveBeenCalledTimes(1);
    expect(nav.textContent).toBe('سياسة الخصوصية·شروط الاستخدام·إعدادات الكوكيز');
    expect(document.querySelector('[data-business-footer]')).toBeNull();
    for (const word of [BUSINESS_INFO.legalName.ar, BUSINESS_INFO.unifiedNumber, 'الرقم الوطني الموحد', 'العنوان الوطني', BUSINESS_INFO.email]) {
      expect(document.body.textContent).not.toContain(word);
    }
  });

  it('each of the three is tall enough to press', () => {
    render(<BusinessFooter compact />);
    for (const el of [...screen.getAllByRole('link'), screen.getByRole('button')]) expect(el.className).toContain('min-h-11');
  });
});
