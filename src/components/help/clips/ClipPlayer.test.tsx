// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { ClipPlayer } from './ClipPlayer';
import { clipDurationLabel, stepIndexAt, type ClipEntry } from './manifest';

// seen-help-clips-real-task.md §3 and §5 «ClipPlayer.test.tsx»: a recorded video, muted, playing on its own;
// the line under it from the manifest's steps by its time, and the progress lines from the same times;
// a whole play counted (ended, or the time back at the start); «تقليل الحركة» and a video that does not come:
// the poster and the steps as text, nothing playing, no error.
const clip: ClipEntry = {
  file: 'orders.0a1b2c3d.mp4', poster: 'orders.0a1b2c3d.jpg', duration: 9.6,
  steps: [{ capKey: 'cap.one', at: 0.4 }, { capKey: 'cap.two', at: 3.6 }, { capKey: 'cap.three', at: 6.8 }],
  recordedAt: '2026-12-15', appCommit: 'abc', watch: ['src/components/Orders.tsx'],
};

let reduced = false;
let play: ReturnType<typeof vi.fn>;
let pause: ReturnType<typeof vi.fn>;
beforeEach(() => {
  reduced = false;
  window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') && reduced, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as any;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: play });
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pause });
});
afterEach(cleanup);

const show = (onLoop = vi.fn(), restart = 0) => {
  const view = render(<ClipPlayer clip={clip} onLoop={onLoop} restart={restart} />);
  const video = () => view.container.querySelector('video')!;
  const at = (t: number) => {
    Object.defineProperty(video(), 'currentTime', { configurable: true, writable: true, value: t });
    fireEvent.timeUpdate(video());
  };
  const cap = () => view.container.querySelector('[data-clip-cap]')!.textContent;
  const fill = (i: number) => view.container.querySelectorAll<HTMLElement>('[data-clip-dot] b')[i].style.transform;
  return { ...view, video, at, cap, fill, onLoop };
};

describe('the manifest\'s times', () => {
  it('the step at a time: the first one before it starts, then the last one begun', () => {
    expect(stepIndexAt(clip.steps, 0)).toBe(0);
    expect(stepIndexAt(clip.steps, 3.59)).toBe(0);
    expect(stepIndexAt(clip.steps, 3.6)).toBe(1);
    expect(stepIndexAt(clip.steps, 9)).toBe(2);
  });
  it('its length as the head shows it', () => {
    expect(clipDurationLabel(9.6)).toBe('0:10');
    expect(clipDurationLabel(13.2)).toBe('0:13');
  });
});

describe('the player', () => {
  it('a muted video that plays inline and loops, its poster first, not loaded before it opens', () => {
    const p = show();
    const v = p.video();
    expect(v.muted).toBe(true);
    expect(v.hasAttribute('playsinline')).toBe(true);
    expect(v.loop).toBe(true);
    expect(v.getAttribute('preload')).toBe('none');
    expect(v.getAttribute('src')).toBe('/help-clips/orders.0a1b2c3d.mp4');
    expect(v.getAttribute('poster')).toBe('/help-clips/orders.0a1b2c3d.jpg');
    expect(play).toHaveBeenCalled();
  });

  it('the line changes with the time, and the progress lines follow it', () => {
    const p = show();
    expect(p.cap()).toBe('cap.one');
    p.at(2.0);
    expect(p.cap()).toBe('cap.one');
    expect(p.fill(0)).toBe('scaleX(0.5)');
    expect(p.fill(1)).toBe('scaleX(0)');
    p.at(5.2);
    expect(p.cap()).toBe('cap.two');
    expect(p.fill(0)).toBe('scaleX(1)');
    expect(p.fill(1)).toBe('scaleX(0.5)');
    p.at(8.2);
    expect(p.cap()).toBe('cap.three');
    expect(p.fill(2)).toBe('scaleX(0.5)');
  });

  it('a whole play counts: «ended», or the time back at the start', () => {
    const p = show();
    p.at(9.4);
    fireEvent.ended(p.video());
    expect(p.onLoop).toHaveBeenLastCalledWith(1);
    p.at(9.5);
    p.at(0.1); // the loop went round
    expect(p.onLoop).toHaveBeenLastCalledWith(2);
    p.at(0.3); // still the same play
    expect(p.onLoop).toHaveBeenCalledTimes(2);
  });

  it('«↺ من الأول» starts it over', () => {
    const p = show();
    p.at(6);
    play.mockClear();
    p.rerender(<ClipPlayer clip={clip} onLoop={p.onLoop} restart={1} />);
    expect(p.video().currentTime).toBe(0);
    expect(play).toHaveBeenCalled();
  });

  it('closed, or the page hidden: it stops', () => {
    const p = show();
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(pause).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    play.mockClear();
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(play).toHaveBeenCalled();
    p.unmount();
    expect(pause).toHaveBeenCalledTimes(2);
  });

  it('«تقليل الحركة»: the poster and the steps as a list; nothing plays', () => {
    reduced = true;
    const p = show();
    expect(p.container.querySelector('video')).toBeNull();
    expect(p.container.querySelector('img')!.getAttribute('src')).toBe('/help-clips/orders.0a1b2c3d.jpg');
    expect([...p.container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['cap.one', 'cap.two', 'cap.three']);
    expect(play).not.toHaveBeenCalled();
  });

  it('a video that does not come: the poster and the steps, and no error said', () => {
    const p = show();
    fireEvent.error(p.video());
    expect(p.container.querySelector('video')).toBeNull();
    expect(p.container.querySelector('img')!.getAttribute('src')).toBe('/help-clips/orders.0a1b2c3d.jpg');
    expect(p.container.querySelectorAll('li')).toHaveLength(3);
    expect(p.container.textContent).not.toMatch(/error|خطأ|تعذر/i);
  });
});
