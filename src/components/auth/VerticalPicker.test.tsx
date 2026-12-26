// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
afterEach(cleanup);

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../services/verticalService', () => ({
  DEFAULT_VERTICAL: 'mens_tailoring',
  listVerticals: async () => [
    { key: 'mens_tailoring', name_ar: 'خياطة رجالية', readiness: 'ready' },
    { key: 'womens_tailoring', name_ar: 'خياطة نسائية', readiness: 'ready' },
    { key: 'fabric_store', name_ar: 'محل أقمشة', readiness: 'coming_soon' },
    { key: 'furniture', name_ar: 'أثاث وتنجيد', readiness: 'coming_soon' },
  ],
}));

import { VerticalPicker, initialVertical } from './VerticalPicker';

describe('VerticalPicker (seen-trial-skip-setup-task.md, question 1)', () => {
  it('the activity from the link, else men\'s tailoring', () => {
    expect(initialVertical('?vertical=womens_tailoring')).toBe('womens_tailoring');
    expect(initialVertical('?ref=x')).toBe('mens_tailoring');
    expect(initialVertical('?vertical=../x')).toBe('mens_tailoring');
  });

  it('one pill per activity, the chosen one pressed, the hint under them', async () => {
    render(<VerticalPicker value="womens_tailoring" onChange={() => {}} />);
    await waitFor(() => expect(screen.getAllByRole('radio')).toHaveLength(3)); // furniture is not offered
    expect(screen.getByRole('radio', { name: 'خياطة نسائية' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'خياطة رجالية' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('signup_vertical.hint')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: /signup_vertical.label/ })).toBeTruthy();
  });

  it('a pill chooses its activity', async () => {
    const onChange = vi.fn();
    render(<VerticalPicker value="mens_tailoring" onChange={onChange} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'خياطة نسائية' }));
    expect(onChange).toHaveBeenCalledWith('womens_tailoring');
  });

  it('an activity not ready yet is shown with «قريباً» and cannot be chosen', async () => {
    const onChange = vi.fn();
    render(<VerticalPicker value="mens_tailoring" onChange={onChange} />);
    const soon = await screen.findByRole('radio', { name: /محل أقمشة/ });
    expect(soon.hasAttribute('disabled')).toBe(true);
    expect(soon.textContent).toContain('onboarding.vertical_coming_soon');
    fireEvent.click(soon);
    expect(onChange).not.toHaveBeenCalled();
  });

  // seen-clothing-direction-task.md, phase 2: Seen is for clothing shops; furniture is not offered to a new shop.
  // The activity stays active (shops on it, the super admin), so the list from the database still has it.
  it('furniture is not offered, not even as «قريباً»', async () => {
    render(<VerticalPicker value="mens_tailoring" onChange={() => {}} />);
    await screen.findByRole('radio', { name: /محل أقمشة/ });
    expect(screen.queryByRole('radio', { name: /أثاث وتنجيد/ })).toBeNull();
  });

  it('the link names an activity not ready: back to one that is', async () => {
    const onChange = vi.fn();
    render(<VerticalPicker value="furniture" onChange={onChange} />);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('mens_tailoring'));
  });
});
