// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { startReveal, startVideoButton } from './reveal';

// seen-landing-restore-design-task.md, phase 3: the page's text is visible
// without this script; a block hides only under the class this adds.
let observed: Element[] = [];
let notify: (entries: Array<{ target: Element; isIntersecting: boolean }>) => void = () => {};
let disconnected = false;
const lessMotion = (yes: boolean) => { window.matchMedia = vi.fn().mockReturnValue({ matches: yes }) as unknown as typeof window.matchMedia; };

beforeEach(() => {
  observed = [];
  disconnected = false;
  lessMotion(false);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof notify) { notify = callback; }
    observe(el: Element) { observed.push(el); }
    unobserve(el: Element) { observed = observed.filter((o) => o !== el); }
    disconnect() { disconnected = true; }
  });
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
  document.body.innerHTML = '<div id="seen-landing"><div class="reveal" id="top-block"></div><div class="reveal" id="far-block"></div><video></video>'
    + '<button data-hero-video-toggle data-pause-label="إيقاف الفيديو" data-play-label="تشغيل الفيديو" aria-label="إيقاف الفيديو" hidden></button></div>';
  const at = (id: string, top: number) => { document.getElementById(id)!.getBoundingClientRect = () => ({ top } as DOMRect); };
  at('top-block', 120);
  at('far-block', 2400);
});
afterEach(() => { vi.unstubAllGlobals(); });

const root = () => document.getElementById('seen-landing')!;
const shown = (id: string) => document.getElementById(id)!.classList.contains('in');

describe('startReveal', () => {
  test('what is on screen is marked shown before the class that hides the rest goes on', () => {
    startReveal(root());
    expect(shown('top-block')).toBe(true);
    expect(shown('far-block')).toBe(false);
    expect(root().classList.contains('reveal-on')).toBe(true);
    expect(observed.map((el) => el.id)).toEqual(['far-block']);
  });

  test('a block shows once it is reached, and is not watched after', () => {
    startReveal(root());
    const far = document.getElementById('far-block')!;
    notify([{ target: far, isIntersecting: false }]);
    expect(shown('far-block')).toBe(false);
    notify([{ target: far, isIntersecting: true }]);
    expect(shown('far-block')).toBe(true);
    expect(observed).toEqual([]);
  });

  test('stopped, nothing of the page is hidden', () => {
    const stop = startReveal(root());
    stop();
    expect(root().classList.contains('reveal-on')).toBe(false);
    expect(disconnected).toBe(true);
  });

  test('less motion, or a browser without the observer: the page stays as it is', () => {
    lessMotion(true);
    startReveal(root());
    expect(root().classList.contains('reveal-on')).toBe(false);
    lessMotion(false);
    vi.stubGlobal('IntersectionObserver', undefined);
    startReveal(root());
    expect(root().classList.contains('reveal-on')).toBe(false);
    expect(observed).toEqual([]);
  });
});

describe('startVideoButton', () => {
  test('the button appears with the video, pauses and plays it, and its name says which', () => {
    const video = root().querySelector('video')!;
    video.play = vi.fn(() => Promise.resolve());
    video.pause = vi.fn();
    const button = root().querySelector('button')!;
    const stop = startVideoButton(root(), video);
    expect(button.hidden).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('إيقاف الفيديو');
    button.click();
    expect(video.pause).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-label')).toBe('تشغيل الفيديو');
    expect(button.classList.contains('paused')).toBe(true);
    button.click();
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(button.getAttribute('aria-label')).toBe('إيقاف الفيديو');
    expect(button.classList.contains('paused')).toBe(false);
    stop();
    expect(button.hidden).toBe(true);
    button.click();
    expect(video.pause).toHaveBeenCalledTimes(1);
  });

  test('a page without the video or the button: nothing to do', () => {
    expect(() => startVideoButton(root(), null)()).not.toThrow();
    root().querySelector('button')!.remove();
    expect(() => startVideoButton(root(), root().querySelector('video'))()).not.toThrow();
  });
});
