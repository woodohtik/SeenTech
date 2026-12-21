// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { AcceptLegalCheckbox } from './AcceptLegalCheckbox';

import ar from '../../i18n/locales/ar.json';

// The agreement's own words are read from the Arabic locale; every other key stays a key.
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => (/^login\.(accept_legal_|\w+_link$)/.test(k) ? (ar.login as Record<string, any>)[k.slice(6)] : k) }) }));
afterEach(cleanup);

it('the meter names the strength and fills as many bars', () => {
  const { container } = render(<PasswordStrengthMeter password="Abcdef1!" />);
  expect(screen.getByText('login.strength.strong')).toBeTruthy();
  expect(container.querySelectorAll('.bg-success')).toHaveLength(4);
});

// seen-legal-final-decisions-2026-12-07.md, decision 18: the founder's words, and never ticked beforehand.
it('the shop owner agrees to the terms and has read the privacy and the refund policies; the box starts empty', () => {
  const onChange = vi.fn();
  const { container } = render(<AcceptLegalCheckbox checked={false} onChange={onChange} />);
  const box = screen.getByRole('checkbox') as HTMLInputElement;
  expect(box.required).toBe(true);
  expect(box.checked).toBe(false);
  expect(container.querySelector('label')!.textContent).toBe('أوافق على شروط الاستخدام، واطّلعت على سياسة الخصوصية وسياسة الاسترجاع');
  const links = screen.getAllByRole('link');
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['/terms', '/privacy', '/refund']);
  // A new tab: what was typed in the form stays.
  for (const a of links) { expect(a.getAttribute('target')).toBe('_blank'); expect(a.getAttribute('rel')).toContain('noopener'); }
  fireEvent.click(box);
  expect(onChange).toHaveBeenCalledWith(true);
});

it('the partner agrees to the terms and the referral programme\'s terms, and has read the privacy policy', () => {
  const { container } = render(<AcceptLegalCheckbox checked={false} onChange={() => {}} variant="partner" />);
  expect(container.querySelector('label')!.textContent).toBe('أوافق على شروط الاستخدام وشروط برنامج الإحالة، واطّلعت على سياسة الخصوصية');
  expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/terms', '/terms#s-8', '/privacy']);
  expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
});

// seen-auth-page-polish-task.md: «قوة كلمة المرور» opens once typing starts; the agreement's box is drawn.
it('the meter stays closed and silent until a password is typed', () => {
  const { container, rerender } = render(<PasswordStrengthMeter password="" />);
  const meter = container.firstElementChild!;
  expect(meter.getAttribute('data-open')).toBe('false');
  expect(meter.getAttribute('aria-hidden')).toBe('true');
  rerender(<PasswordStrengthMeter password="a" />);
  expect(container.firstElementChild!.getAttribute('data-open')).toBe('true');
  expect(container.firstElementChild!.hasAttribute('aria-hidden')).toBe(false);
});

it('the agreement\'s box is drawn over a real checkbox: still a tab stop and named, ticked by a press', () => {
  const onChange = vi.fn();
  const { container } = render(<AcceptLegalCheckbox checked={false} onChange={onChange} />);
  const input = screen.getByRole('checkbox') as HTMLInputElement;
  // The real input, invisible over the drawn box: the keyboard, a screen reader and a pointer all reach it.
  expect(input.className).toContain('opacity-0');
  expect(input.tabIndex).not.toBe(-1);
  expect(input.getAttribute('aria-hidden')).toBeNull();
  expect(container.querySelector('[data-legal-box]')!.getAttribute('aria-hidden')).toBe('true');
  fireEvent.click(input);
  expect(onChange).toHaveBeenCalledWith(true);
});

it('the agreement shakes when the account is asked for without it', () => {
  const { container, rerender } = render(<AcceptLegalCheckbox checked={false} onChange={() => {}} shakeKey={0} />);
  expect(container.querySelector('label')!.className).not.toContain('seen-shake');
  rerender(<AcceptLegalCheckbox checked={false} onChange={() => {}} shakeKey={2} />);
  expect(container.querySelector('label')!.className).toContain('seen-shake');
});
