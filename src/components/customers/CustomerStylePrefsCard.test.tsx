// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CustomerSideStrip, CustomerStylePrefsCard } from './CustomerStylePrefsCard';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: { count?: number }) => (o?.count != null ? `${k}:${o.count}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 2: the customer
 * page's «تفضيلات التفصيل (اختياري)». It starts folded and shows what is
 * chosen; its header opens it; it folds the side panel to a strip.
 */
afterEach(cleanup);

const card = (over: Partial<React.ComponentProps<typeof CustomerStylePrefsCard>> = {}) => {
  const props = { values: {}, saved: null, onChange: vi.fn(), onClear: vi.fn(), onFoldSide: vi.fn(), sidePanelId: 'side', styleRows: [], ...over };
  render(<CustomerStylePrefsCard {...props} />);
  return props;
};
const toggle = () => screen.getByRole('button', { name: /customers\.style_prefs\.title/ });

describe('the customer page\'s tailoring preferences', () => {
  it('starts folded, showing the chosen ones by their names', () => {
    card({ values: { collarType: 'classic', cuttingType: 'saudi' } });
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('customers.style_prefs.count:2')).toBeTruthy();
    const chips = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(chips).toEqual(['measurements.style_group.collarType: measurements.style.collarType.classic', 'measurements.style_group.cuttingType: measurements.style.cuttingType.saudi']);
    // The options are out of Tab's way and the reader's while folded.
    expect(screen.queryByRole('button', { name: 'measurements.style.collarType.mandarin' })).toBeNull();
  });

  it('folded with nothing chosen says so', () => {
    card();
    expect(screen.getByText('customers.style_prefs.none')).toBeTruthy();
  });

  it('its header opens and folds it; open, the five parts and «مسح التفضيلات»', () => {
    const p = card({ values: { collarType: 'classic' } });
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby')).filter(Boolean)).toEqual(
      ['style-part-neck', 'style-part-chest', 'style-part-sleeve', 'style-part-closure', 'style-part-cutting']);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    expect(p.onChange).toHaveBeenLastCalledWith('collarType', ''); // pressed again: taken back
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.cuttingType.saudi' }));
    expect(p.onChange).toHaveBeenLastCalledWith('cuttingType', 'saudi');
    fireEvent.click(screen.getByRole('button', { name: 'customers.style_prefs.clear' }));
    expect(p.onClear).toHaveBeenCalled();
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('a group the shop hid shows when the customer has a value in it, marked «مخفية»', () => {
    card({ values: { cuttingType: 'saudi' }, saved: { cuttingType: 'saudi' }, styleGroups: [{ group_key: 'cuttingType', hidden: true }] });
    fireEvent.click(toggle());
    expect(screen.getByText('measurements.style_group_hidden')).toBeTruthy();
  });

  it('the fold-to-the-side button sits in its header, a button of its own', () => {
    const p = card();
    const fold = screen.getByRole('button', { name: 'customers.style_prefs.fold_side' });
    expect(fold.getAttribute('aria-controls')).toBe('side');
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(fold.contains(toggle())).toBe(false);
    fireEvent.click(fold);
    expect(p.onFoldSide).toHaveBeenCalled();
  });

  it('the strip: opens the panel back, with the count and a note mark when notes are written', () => {
    const onOpen = vi.fn();
    render(<CustomerSideStrip count={3} hasNotes onOpen={onOpen} sidePanelId="side" />);
    const strip = screen.getByRole('button', { name: 'customers.style_prefs.open_side' });
    expect(strip.getAttribute('aria-expanded')).toBe('false');
    expect(strip.textContent).toContain('3');
    expect(screen.getByTitle('customers.style_prefs.notes_written')).toBeTruthy();
    fireEvent.click(strip);
    expect(onOpen).toHaveBeenCalled();
    cleanup();
    render(<CustomerSideStrip count={0} hasNotes={false} onOpen={onOpen} sidePanelId="side" />);
    expect(screen.queryByTitle('customers.style_prefs.notes_written')).toBeNull();
  });
});
