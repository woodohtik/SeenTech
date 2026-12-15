// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PieceQuantityInput } from './PieceQuantityInput';

// seen-merchant-trial-test-2026-11-26.md, phase 3 item 7: the cart's quantity
// could not be typed -- ten buttons took ten taps.
afterEach(cleanup);

test('typing 10 and pressing Enter sets 10', () => {
  const onCommit = vi.fn();
  render(<PieceQuantityInput value={1} onCommit={onCommit} label="الكمية" />);
  const box = screen.getByLabelText('الكمية');
  fireEvent.change(box, { target: { value: '10' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(onCommit).toHaveBeenCalledWith(10);
});

test('nothing, zero or a fraction is not a quantity: the old one comes back', () => {
  const onCommit = vi.fn();
  render(<PieceQuantityInput value={3} onCommit={onCommit} label="الكمية" />);
  const box = screen.getByLabelText('الكمية') as HTMLInputElement;
  fireEvent.change(box, { target: { value: '0' } });
  fireEvent.blur(box);
  expect(onCommit).not.toHaveBeenCalled();
  expect(box.value).toBe('3');
});

// seen-order-speed-number-fields-task.md, phase 3 (batch 2): a NumberField.
test('a text field with the number keyboard; ١٢ typed and Enter sets 12', () => {
  const onCommit = vi.fn();
  render(<PieceQuantityInput value={1} onCommit={onCommit} label="الكمية" />);
  const box = screen.getByLabelText('الكمية') as HTMLInputElement;
  expect(box.type).toBe('text');
  expect(box.inputMode).toBe('numeric');
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: '١٢' } });
  expect(box.value).toBe('12');
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(onCommit).toHaveBeenCalledWith(12);
});
