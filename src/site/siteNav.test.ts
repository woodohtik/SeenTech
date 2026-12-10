// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderSiteHeader } from './siteChrome';

// seen-site-chrome-unify-task.md, phase 1: the header's menu button on a phone, through
// public/assets/site-nav.js (a file, not a script in the page: the CSP is script-src 'self').
const SCRIPT = readFileSync('public/assets/site-nav.js', 'utf8');

beforeAll(() => { new Function(SCRIPT)(); });
beforeEach(() => { document.body.innerHTML = renderSiteHeader({ current: 'blog' }); });

const nav = () => document.querySelector('.sc-nav')!;
const button = () => document.querySelector<HTMLButtonElement>('[data-sc-burger]')!;

describe('the site header\'s menu', () => {
  it('the button opens it and says so, and a second press closes it', () => {
    expect(button().getAttribute('aria-expanded')).toBe('false');
    button().click();
    expect(nav().classList.contains('open')).toBe(true);
    expect(button().getAttribute('aria-expanded')).toBe('true');
    button().click();
    expect(nav().classList.contains('open')).toBe(false);
    expect(button().getAttribute('aria-expanded')).toBe('false');
  });

  it('a press on one of its links closes it', () => {
    button().click();
    document.querySelector<HTMLAnchorElement>('.sc-links a[href="/#faq"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(nav().classList.contains('open')).toBe(false);
  });

  it('Esc closes it and puts the focus back on the button', () => {
    button().click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(nav().classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe(button());
  });

  it('loaded twice (index.html and a page), it still opens once per press', () => {
    new Function(SCRIPT)();
    button().click();
    expect(nav().classList.contains('open')).toBe(true);
  });

  it('serves a header drawn after it loaded (the policies\' pages, drawn by React)', () => {
    document.body.innerHTML = `<div>${renderSiteHeader({ current: 'legal', lang: 'en' })}</div>`;
    button().click();
    expect(nav().classList.contains('open')).toBe(true);
  });

  it('the button has a name and says what it controls', () => {
    expect(button().getAttribute('aria-label')).toBeTruthy();
    expect(button().getAttribute('type')).toBe('button');
  });
});
