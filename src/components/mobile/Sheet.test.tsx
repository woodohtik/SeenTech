// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Sheet } from './Sheet';
import { ListCards } from './list/ListCard';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { dir: () => 'rtl' } }) }));

// seen-mobile-first-task.md, the tablet (decision of 15 December): from 640px wide (a tablet upright,
// still the phone's shell) a window is in the middle at 560px, not a sheet the screen's width, and the
// cards go two by two. jsdom draws nothing, so these hold the classes; golden 34 measures them at 820.
describe('the tablet upright', () => {
  it('a sheet is a window in the middle, 560px wide, with no handle', () => {
    render(<Sheet open onClose={() => {}} title="جديد"><p>x</p></Sheet>);
    const panel = document.querySelector('[data-sheet]')!;
    expect(panel.className).toContain('sm:max-w-[560px]');
    expect(panel.className).toContain('sm:rounded-[1.375rem]');
    expect(panel.parentElement!.className).toContain('sm:items-center');
    expect(panel.querySelector('[data-sheet-handle]')!.className).toContain('sm:hidden');
  });

  it('on the phone it stays a sheet from the bottom', () => {
    render(<Sheet open onClose={() => {}} title="جديد"><p>x</p></Sheet>);
    const panel = document.querySelector('[data-sheet]')!;
    expect(panel.className).toContain('rounded-t-[1.375rem]');
    expect(panel.parentElement!.className).toMatch(/(^| )bottom-0( |$)/);
  });

  it('the cards are one column, and two once the content is 640px wide', () => {
    render(<ListCards label="الطلبات"><div>a</div><div>b</div></ListCards>);
    const list = screen.getByRole('list', { name: 'الطلبات' });
    expect(list.className).toMatch(/(^| )grid( |$)/);
    expect(list.className).toContain('main-640:grid-cols-2');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});
