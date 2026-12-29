// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import LoginHeroDecor from './LoginHeroDecor';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

// seen-clothing-direction-task.md, phase 2: the login screen's third badge is a dress, «عبايات وفساتين», not a sofa.
describe('the login screen\'s badges', () => {
  afterEach(cleanup);

  it('a dress for women\'s tailoring; no sofa, no upholstery', () => {
    const { container } = render(<LoginHeroDecor />);
    expect(container.textContent).toContain('login.vertical_womens');
    expect(container.textContent).not.toContain('login.vertical_upholstery');
    expect(container.querySelector('svg.lucide-sofa')).toBeNull();
    expect(container.querySelector('[data-badge="womens"] svg')).not.toBeNull();
  });

  it('the three languages say it', () => {
    const word = (lang: string) => JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf8')).login;
    expect(word('ar').vertical_womens).toBe('عبايات وفساتين');
    expect(word('en').vertical_womens).toBe('Abayas and dresses');
    expect(word('ur').vertical_womens).toBe('عبایا اور لباس');
    for (const lang of ['ar', 'en', 'ur']) expect(word(lang).vertical_upholstery, lang).toBeUndefined();
  });
});
