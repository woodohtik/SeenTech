// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';
import { AcceptLegalCheckbox } from './AcceptLegalCheckbox';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
afterEach(cleanup);

it('the meter names the strength and fills as many bars', () => {
  const { container } = render(<PasswordStrengthMeter password="Abcdef1!" />);
  expect(screen.getByText('login.strength.strong')).toBeTruthy();
  expect(container.querySelectorAll('.bg-success')).toHaveLength(4);
});

it('the terms box is required and links the terms and the privacy policy', () => {
  const onChange = vi.fn();
  render(<AcceptLegalCheckbox checked={false} onChange={onChange} />);
  const box = screen.getByRole('checkbox') as HTMLInputElement;
  expect(box.required).toBe(true);
  expect(screen.getByRole('link', { name: 'login.terms_link' }).getAttribute('href')).toBe('/terms');
  expect(screen.getByRole('link', { name: 'login.privacy_link' }).getAttribute('href')).toBe('/privacy');
  fireEvent.click(box);
  expect(onChange).toHaveBeenCalledWith(true);
});
