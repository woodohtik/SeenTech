// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-trust-compliance-task.md, phase 4 (finding ن3); the words are the final texts' section 6.
const lang = vi.hoisted(() => ({ value: 'ar' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: lang.value } }) }));

import CustomerPrivacyLine from './CustomerPrivacyLine';

afterEach(() => { cleanup(); lang.value = 'ar'; });

describe("the privacy line on a shop's customer pages", () => {
  it('the measurements link says whose shop the data goes to, in the founder\'s words', () => {
    const { container } = render(<CustomerPrivacyLine kind="measurements" shopName="خياط النخبة" />);
    expect(container.textContent).toBe('بياناتك تُرسل إلى «خياط النخبة» لتفصيل طلبك، ويحفظها عبر منصة سِين. كيف نحمي بياناتك');
    const link = screen.getByRole('link', { name: 'كيف نحمي بياناتك' });
    expect(link.getAttribute('href')).toBe('/privacy');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('the tracking page says whose order it shows', () => {
    const { container } = render(<CustomerPrivacyLine kind="tracking" shopName="خياط النخبة" />);
    expect(container.textContent).toBe('هذه الصفحة تعرض حالة طلبك لدى «خياط النخبة». سياسة الخصوصية');
    expect(screen.getByRole('link', { name: 'سياسة الخصوصية' }).getAttribute('href')).toBe('/privacy');
  });

  it('in another language the policy opens in that language', () => {
    lang.value = 'ur';
    render(<CustomerPrivacyLine kind="tracking" shopName="X" />);
    expect(screen.getByRole('link').getAttribute('href')).toBe('/privacy?lang=ur');
  });

  it('nothing is shown before the shop\'s name is known', () => {
    const { container } = render(<CustomerPrivacyLine kind="tracking" shopName="" />);
    expect(container.textContent).toBe('');
  });

  it('both pages carry it', () => {
    const read = (f: string) => readFileSync(path.resolve(__dirname, f), 'utf8');
    expect(read('CustomerMeasurementsForm.tsx')).toContain('<CustomerPrivacyLine kind="measurements" shopName={shopName} />');
    expect(read('OrderTracking.tsx')).toContain("<CustomerPrivacyLine kind=\"tracking\" shopName={order?.shop_name ?? ''} />");
  });
});
