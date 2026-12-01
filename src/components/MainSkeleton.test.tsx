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

it('the partner portal: no sidebar, the referral page\'s shape', () => {
  window.history.replaceState(null, '', '/partner/referrals');
  const { container } = render(<MainSkeleton />);
  expect(container.querySelector('aside')).toBeNull();
  expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
});
