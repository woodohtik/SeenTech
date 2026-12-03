// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{amount.toFixed(2)}</span> }));
import { SignedAmount } from './SignedAmount';

afterEach(cleanup);

// seen-live-audit-round4-2026-12-03-task.md, N8: the shift-closing lines read
// «360.00+», «-60.00» and «-0.00» -- in a right-to-left line the plus went
// after the number and the minus before it, and a zero carried a sign.
describe('SignedAmount', () => {
  it('keeps the sign before the number, in a left-to-right run', () => {
    const el = render(<SignedAmount amount={360} sign="+" />).container.firstElementChild as HTMLElement;
    expect(el.getAttribute('dir')).toBe('ltr');
    expect(el.textContent).toBe('+360.00');
  });

  it('a zero has no sign', () => {
    expect(render(<SignedAmount amount={0} sign="-" />).container.textContent).toBe('0.00');
  });
});
