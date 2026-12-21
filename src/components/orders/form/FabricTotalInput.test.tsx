// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import FabricTotalInput from './FabricTotalInput';

// seen-order-speed-number-fields-task.md, phase 3 (batch 1): the line's fabric total is a NumberField.
afterEach(cleanup);
const box = () => screen.getByLabelText('m') as HTMLInputElement;
const at = (value: number | null, onCommit = vi.fn()) => { render(<><label htmlFor="ft">m</label><FabricTotalInput id="ft" value={value} onCommit={onCommit} /></>); return onCommit; };

describe('the fabric total', () => {
  it('a text field for meters; none yet: empty, «0» in grey', () => {
    at(null);
    expect(box().type).toBe('text');
    expect(box().inputMode).toBe('decimal');
    expect(box().value).toBe('');
    expect(box().placeholder).toBe('0');
  });

  it('its total is shown; «١٠٫٥» is 10.5; «10.» waits', () => {
    const commit = at(6.4);
    expect(box().value).toBe('6.4');
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: '١٠٫٥' } });
    expect(commit).toHaveBeenLastCalledWith(10.5);
    fireEvent.change(box(), { target: { value: '10.' } });
    expect(box().value).toBe('10.');
  });

  it('cleared: nothing is committed', () => {
    const commit = at(6.4);
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: '' } });
    expect(commit).not.toHaveBeenCalled();
  });
});
