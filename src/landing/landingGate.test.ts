// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from 'vitest';
import { keepLanding, landingNode, showApp, showLanding } from './landingGate';

// seen-seo-home-landing-pages-task.md, phase 3: the build writes the home
// page inside #root; React's first render replaces what is in #root.
beforeEach(() => {
  document.body.innerHTML = '<div id="root"><div id="seen-splash"></div><div id="seen-landing"><h1>نظام</h1></div></div>';
});

describe('the home page stays in the page when React takes #root', () => {
  test('it moves beside #root, whole, before React renders', () => {
    const root = document.getElementById('root')!;
    const node = landingNode()!;
    keepLanding(root);
    expect(node.parentElement).toBe(document.body);
    expect(node.nextElementSibling).toBe(root);
    root.innerHTML = '<main>the app</main>'; // React's first render
    expect(landingNode()).toBe(node);
    expect(node.querySelector('h1')!.textContent).toBe('نظام');
  });

  test('called again, or with no page in the file, it does nothing', () => {
    const root = document.getElementById('root')!;
    keepLanding(root);
    keepLanding(root);
    expect(document.querySelectorAll('#seen-landing')).toHaveLength(1);
    document.body.innerHTML = '<div id="root"></div>';
    expect(() => keepLanding(document.getElementById('root')!)).not.toThrow();
  });

  test('<html data-app> is the one switch between the page and the app', () => {
    showApp();
    expect(document.documentElement.hasAttribute('data-app')).toBe(true);
    showLanding();
    expect(document.documentElement.hasAttribute('data-app')).toBe(false);
  });
});
