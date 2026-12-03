// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const lang = vi.hoisted(() => ({ value: 'ar' }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: lang.value } }) }));

import { PriceDisplay } from './PriceDisplay';

afterEach(cleanup);

// seen-live-audit-round3-2026-12-03-task.md N3 (founder question 3, default
// taken): every amount in Urdu and English read «SAR 150.00»; the Saudi
// riyal sign is the same in every language.
describe('PriceDisplay', () => {
  for (const l of ['ar', 'ur', 'en']) {
    it(`${l}: the riyal sign, not «SAR»`, () => {
      lang.value = l;
      const { container } = render(<PriceDisplay amount={150} />);
      expect(container.textContent).not.toContain('SAR');
      expect(container.querySelector('svg')).not.toBeNull();
    });
  }

  it('Urdu reads right to left like Arabic: the sign after the number', () => {
    lang.value = 'ur';
    const { container } = render(<PriceDisplay amount={150} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('dir')).toBe('rtl');
    expect(root.lastElementChild?.tagName.toLowerCase()).toBe('svg');
  });

  it('English: the sign before the number', () => {
    lang.value = 'en';
    const { container } = render(<PriceDisplay amount={150} />);
    expect((container.firstElementChild as HTMLElement).firstElementChild?.tagName.toLowerCase()).toBe('svg');
  });

  it('no sign when asked for none', () => {
    lang.value = 'en';
    const { container } = render(<PriceDisplay amount={150} showSymbol={false} />);
    expect(container.querySelector('svg')).toBeNull();
    expect(container.textContent).not.toContain('SAR');
  });
});
