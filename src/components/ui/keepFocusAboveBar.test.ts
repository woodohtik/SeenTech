// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { keepAboveBar, scrollToPageTop } from './keepFocusAboveBar';

/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 4: the layout guard
 * found fields reached with Tab left under the customer page's save bar (the
 * measurement notes, the notes box on a phone) -- scroll-margin did not move
 * them. The field focused is brought above the bar.
 */
const rect = (top: number, height: number) => ({ top, bottom: top + height, left: 0, right: 100, width: 100, height, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

function setup(fieldTop: number, fieldHeight: number, barTop: number) {
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  Object.defineProperty(scroller, 'scrollHeight', { value: 5000 });
  Object.defineProperty(scroller, 'clientHeight', { value: 800 });
  const field = document.createElement('input');
  const bar = document.createElement('div');
  scroller.append(field, bar);
  document.body.append(scroller);
  field.getBoundingClientRect = () => rect(fieldTop - scroller.scrollTop, fieldHeight);
  bar.getBoundingClientRect = () => rect(barTop, 80);
  return { scroller, field, bar };
}

describe('keepAboveBar', () => {
  it('a field under the bar: the page scrolls it just above the bar', () => {
    const { scroller, field, bar } = setup(700, 40, 720);
    keepAboveBar(field, bar);
    expect(scroller.scrollTop).toBe(700 + 40 - 720 + 16);
    expect(field.getBoundingClientRect().bottom).toBeLessThanOrEqual(bar.getBoundingClientRect().top - 16);
  });

  it('a field above the bar: nothing moves', () => {
    const { scroller, field, bar } = setup(300, 40, 720);
    keepAboveBar(field, bar);
    expect(scroller.scrollTop).toBe(0);
  });

  it('a field inside the bar is left alone (its own buttons)', () => {
    const { scroller, bar } = setup(300, 40, 720);
    const save = document.createElement('button');
    bar.append(save);
    save.getBoundingClientRect = () => rect(740, 44);
    keepAboveBar(save, bar);
    expect(scroller.scrollTop).toBe(0);
  });
});

describe('scrollToPageTop', () => {
  it('a page opened from a scrolled list starts at its top (its header seen)', () => {
    const { scroller, field } = setup(700, 40, 720);
    scroller.scrollTop = 135;
    scrollToPageTop(field);
    expect(scroller.scrollTop).toBe(0);
  });
});
