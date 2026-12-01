// @vitest-environment jsdom
import { test, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const source = readFileSync(path.join(__dirname, 'landing-bridge.js'), 'utf8');

// Executes the real script once against this test file's jsdom globals.
// ResizeObserver doesn't exist in jsdom, so it's stubbed before running --
// only the click-interception behavior is under test here.
(globalThis as any).ResizeObserver = class {
  observe() {}
  disconnect() {}
};
new Function(source).call(window);

function clickLink(href: string, target?: string): MouseEvent {
  const a = document.createElement('a');
  a.setAttribute('href', href);
  if (target) a.setAttribute('target', target);
  document.body.appendChild(a);
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  a.dispatchEvent(event);
  document.body.removeChild(a);
  return event;
}

function stubParentPostMessage() {
  const postMessage = vi.fn();
  Object.defineProperty(window, 'parent', { value: { postMessage }, configurable: true });
  return postMessage;
}

// seen-referral-program-fix-unify-task.md: a target="_parent" link on this
// site (the static /blog pages, the register buttons) is told to the parent
// marked `hard` -- the parent puts the referral code on it and loads it as a
// real page; another site's link and _blank stay the browser's.
test('a target="_parent" link on this site goes to the parent marked hard (a real page load there)', () => {
  const postMessage = stubParentPostMessage();
  const event = clickLink('/login?view=register', '_parent');
  expect(postMessage).toHaveBeenCalledWith({ type: 'NAVIGATE', path: '/login?view=register', hard: true }, '*');
  expect(event.defaultPrevented).toBe(true);
});

test("another site's link, a //host link and a _blank link are left to the browser", () => {
  const postMessage = stubParentPostMessage();
  for (const [href, target] of [['https://wa.me/966500000000', '_blank'], ['//evil.example/x', '_parent'], ['/terms', '_blank']] as const) {
    const event = clickLink(href, target);
    expect(event.defaultPrevented).toBe(false);
  }
  expect(postMessage).not.toHaveBeenCalled();
});

test('a plain same-SPA link with no target is still intercepted and routed through postMessage NAVIGATE', () => {
  const postMessage = stubParentPostMessage();
  const event = clickLink('/?view=register');
  expect(postMessage).toHaveBeenCalledWith({ type: 'NAVIGATE', path: '/?view=register', hard: false }, '*');
  expect(event.defaultPrevented).toBe(true);
});
