// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ListCard } from './ListCard';

afterEach(cleanup);

// seen-mobile-first-task.md, golden zz-layout-guard (target-under-24): the card's name is the button
// that opens it. Its ::after covers the card, but the button's own box is what the guard (and a
// screen reader's focus ring) measures: at least 24px tall, not the 21px of the title's line.
describe('ListCard', () => {
  it('the name button is at least 24px tall', () => {
    render(<ListCard title="عميل" onOpen={() => {}} />);
    const btn = screen.getByRole('button', { name: 'عميل' });
    expect(btn.className).toMatch(/(^|\s)min-h-6(\s|$)/);
  });
});
