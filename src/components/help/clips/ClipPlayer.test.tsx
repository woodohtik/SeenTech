// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { ClipPlayer } from './ClipPlayer';
import { clipDurationMs } from './timing';
import type { ClipScene } from './types';

// seen-help-clips-task.md, phase 1 «ClipPlayer.tsx»: move the pointer, the press, the state, the line, the
// progress; then from the top, and onLoop(n). With «تقليل الحركة»: no moving pointer, the step changes at once.
type S = { a: string };
const scene: ClipScene<S> = {
  initial: { a: 'x' },
  steps: [
    { at: 'one', capKey: 'cap.one', ms: 1000, state: { a: 'y' } },
    { at: 'two', click: true, capKey: 'cap.two', ms: 1000, state: { a: 'z' }, then: [{ after: 300, state: { a: 'w' } }] },
  ],
  Scene: ({ s }) => <div><span data-k="one">1</span><span data-k="two">2</span><i data-testid="a">{s.a}</i></div>,
};

let reduced = false;
beforeEach(() => {
  vi.useFakeTimers();
  reduced = false;
  window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') && reduced, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as any;
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const play = (onLoop = vi.fn()) => {
  const view = render(<ClipPlayer scene={scene} onLoop={onLoop} />);
  const cap = () => view.container.querySelector('[data-clip-cap]')!.textContent;
  const a = () => view.getByTestId('a').textContent;
  const done = () => view.container.querySelectorAll('[data-clip-dot][data-done="true"]').length;
  return { ...view, cap, a, done, onLoop };
};

describe('the player', () => {
  it('a clip lasts its steps, with a start and a pause at the end', () => {
    expect(clipDurationMs(scene)).toBe(300 + 2000 + 600);
  });

  it('step by step: the line, then the state; a press takes longer to land', () => {
    const p = play();
    expect(p.a()).toBe('x');
    wait(300);
    expect(p.cap()).toBe('cap.one');
    wait(499);
    expect(p.a()).toBe('x');
    wait(1);
    expect(p.a()).toBe('y');
    wait(500); // 1300: the second step
    expect(p.cap()).toBe('cap.two');
    expect(p.done()).toBe(1);
    wait(859);
    expect(p.a()).toBe('y');
    wait(1);
    expect(p.a()).toBe('z');
    wait(300);
    expect(p.a()).toBe('w');
  });

  it('at the end: from the top, and onLoop counts the whole plays', () => {
    const p = play();
    wait(2_899);
    expect(p.onLoop).not.toHaveBeenCalled();
    wait(1);
    expect(p.onLoop).toHaveBeenCalledWith(1);
    expect(p.a()).toBe('x');
    wait(2_900);
    expect(p.onLoop).toHaveBeenLastCalledWith(2);
  });

  it('closed, it stops: nothing runs after', () => {
    const p = play();
    wait(400);
    p.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('the pointer goes to the step\'s element, and presses on a press', () => {
    const p = play();
    const cursor = () => p.container.querySelector<HTMLElement>('[data-clip-cursor]')!;
    wait(300);
    expect(cursor().dataset.at).toBe('one');
    expect(cursor().style.transition).not.toBe('none');
    wait(1_000);
    expect(cursor().dataset.at).toBe('two');
    wait(720);
    expect(cursor().dataset.click).toBe('true');
  });

  it('«تقليل الحركة»: the pointer does not travel, and each step lands at once', () => {
    reduced = true;
    const p = play();
    wait(300);
    expect(p.a()).toBe('y');
    expect(p.container.querySelector<HTMLElement>('[data-clip-cursor]')!.style.transition).toBe('none');
    wait(1_000);
    expect(p.a()).toBe('w');
  });
});
