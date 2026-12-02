// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PhoneText } from './PhoneText';

afterEach(() => cleanup());

// seen-full-live-audit-2026-12-02-task.md, T5: «966500000101+» in the customers table.
describe('a phone number on the screen', () => {
  it('reads left to right and is isolated, whatever the page direction', () => {
    const { container } = render(<div dir="rtl"><PhoneText value="+966500000101" /></div>);
    const el = container.querySelector('bdi')!;
    expect(el.getAttribute('dir')).toBe('ltr');
    expect(el.textContent).toBe('+966500000101');
  });

  it('no number, nothing shown', () => {
    const { container } = render(<PhoneText value="" />);
    expect(container.innerHTML).toBe('');
  });
});
