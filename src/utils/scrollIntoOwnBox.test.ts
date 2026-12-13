// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrollIntoOwnBox } from './scrollIntoOwnBox';

// e2e/golden/22-order-no-scroll.spec.ts, 360x640, failed in runs 48680459435 and 48918460806: after «تأكيد»
// with a field missing, the form brought it into view with scrollIntoView({ block: 'center' }), which also
// scrolls the overflow:hidden boxes around the page. The whole page moved up and the bar sat 29px above the
// window's bottom. Only the field's own scrolling box may move.
function box(overflowY: string, rect: { top: number; height: number }, scroll = { height: 1000, client: 300 }) {
  const el = document.createElement('div');
  el.style.overflowY = overflowY;
  Object.defineProperty(el, 'scrollHeight', { value: scroll.height });
  Object.defineProperty(el, 'clientHeight', { value: scroll.client });
  el.getBoundingClientRect = () => ({ top: rect.top, height: rect.height, bottom: rect.top + rect.height, left: 0, right: 0, width: 0, x: 0, y: rect.top, toJSON: () => ({}) });
  el.scrollTo = vi.fn() as unknown as typeof el.scrollTo;
  return el;
}

afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('scrollIntoOwnBox', () => {
  it('moves only the nearest box that scrolls, and centres the field in it', () => {
    const page = box('hidden', { top: 0, height: 640 });
    const list = box('auto', { top: 100, height: 300 });
    const field = box('visible', { top: 450, height: 40 }, { height: 0, client: 0 });
    page.appendChild(list); list.appendChild(field); document.body.appendChild(page);
    Object.defineProperty(list, 'scrollTop', { value: 50, writable: true });
    const windowScroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);

    scrollIntoOwnBox(field, 'auto');

    // 50 + (450 - 100) - (300 - 40) / 2 = 270
    expect(list.scrollTo).toHaveBeenCalledWith({ top: 270, behavior: 'auto' });
    expect(page.scrollTo).not.toHaveBeenCalled();
    expect(windowScroll).not.toHaveBeenCalled();
  });

  it('skips a box that could scroll but has nothing to scroll', () => {
    const outer = box('auto', { top: 0, height: 600 });
    const inner = box('auto', { top: 0, height: 600 }, { height: 600, client: 600 });
    const field = box('visible', { top: 700, height: 20 }, { height: 0, client: 0 });
    outer.appendChild(inner); inner.appendChild(field); document.body.appendChild(outer);
    scrollIntoOwnBox(field, 'auto');
    expect(inner.scrollTo).not.toHaveBeenCalled();
    expect(outer.scrollTo).toHaveBeenCalledTimes(1);
  });

  it('a page that scrolls itself is scrolled as a page', () => {
    const field = box('visible', { top: 900, height: 40 }, { height: 0, client: 0 });
    document.body.appendChild(field);
    const windowScroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    scrollIntoOwnBox(field, 'auto');
    expect(windowScroll).toHaveBeenCalledTimes(1);
  });
});
