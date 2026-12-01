// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import MainSkeleton from './MainSkeleton';

// seen-referral-program-fix-unify-task.md, ن7: the partner portal has no
// sidebar -- while it loads it shows the referral page's own shape.
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });

it('the app: the sidebar shape', () => {
  window.history.replaceState(null, '', '/orders');
  const { container } = render(<MainSkeleton />);
  expect(container.querySelector('aside')).toBeTruthy();
});

// seen-splash-pickers-style-groups-google-signup-task.md, phase 1: the logo the
// sidebar shows, at its size, so it doesn't change when the screen arrives.
it("the app: the sidebar's own logo at its size, not a scissors icon", () => {
  window.history.replaceState(null, '', '/orders');
  const { container } = render(<MainSkeleton />);
  const logo = container.querySelector('aside img');
  expect(logo?.getAttribute('src')).toBe('/Logo.svg');
  expect(logo?.className).toContain('w-[120px] h-[80px]');
  expect(container.querySelector('aside svg')).toBeNull();
});

it('the partner portal: no sidebar, the referral page\'s shape', () => {
  window.history.replaceState(null, '', '/partner/referrals');
  const { container } = render(<MainSkeleton />);
  expect(container.querySelector('aside')).toBeNull();
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
});
