// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Sheet } from './Sheet';
import { ListCards } from './list/ListCard';

afterEach(cleanup);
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

// Golden 11, 1 January 2027: «طلب جديد» pressed while «جديد» was still opening. Headless UI waited for the wrong
// animation and never ended the close: nothing to see, and a clear layer over the page that took every press.
describe('a closed sheet goes, whatever its animation does', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
  const sheet = (open: boolean) => <Sheet open={open} onClose={() => {}} title="جديد"><p>x</p></Sheet>;
  const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  it('an animation that never ends does not keep it on the page, and it opens again', async () => {
    vi.useFakeTimers();
    class NeverEnds { playState = 'running'; finished = new Promise<void>(() => {}); }
    vi.stubGlobal('CSSTransition', NeverEnds);
    Element.prototype.getAnimations ??= () => [];
    vi.spyOn(Element.prototype, 'getAnimations').mockImplementation(() => [new NeverEnds() as unknown as Animation]);
    const { rerender } = render(sheet(true));
    await pass(50);
    rerender(sheet(false));
    await pass(1000);
    expect(document.querySelector('[data-sheet]')).toBeNull();
    rerender(sheet(true));
    await pass(1000);
    expect(document.querySelector('[data-sheet]')).not.toBeNull();
  });
});

// The first cure of the clear layer (1 January 2027) put the sheet on the page already open: it appeared at once, without sliding.
describe('a sheet slides in', () => {
  it('on its first opening, and on the next', async () => {
    const sheet = (open: boolean) => <Sheet open={open} onClose={() => {}} title="جديد"><p>x</p></Sheet>;
    const { rerender } = render(sheet(false));
    for (const round of [1, 2]) {
      rerender(sheet(true));
      expect(document.querySelector('[data-sheet]')!.className, `opening ${round}`).toContain('ease-out');
      rerender(sheet(false));
      await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
      expect(document.querySelector('[data-sheet]'), `closing ${round}`).toBeNull();
    }
  });
});
