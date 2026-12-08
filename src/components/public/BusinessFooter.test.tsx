// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'ar' } }) }));
vi.mock('../../utils/whatsapp', () => ({ openWhatsApp: vi.fn() }));
vi.mock('../../lib/consent', () => ({ openConsentSettings: vi.fn() }));

import BusinessFooter from './BusinessFooter';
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
});
