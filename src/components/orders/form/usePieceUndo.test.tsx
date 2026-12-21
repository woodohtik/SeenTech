// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useFieldArray, useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.name !== undefined ? `${k}:${o.name}` : k) }) }));

import { usePieceUndo } from './usePieceUndo';

// seen-order-inline-customer-task.md, item 9: deleting a piece asks nothing; «تراجع» for 6 seconds brings it back whole, in its place.
afterEach(() => { cleanup(); vi.useRealTimers(); });

let lines: () => any[] = () => [];
let picked = -1;
function Harness() {
  const { control, getValues } = useForm<any>({ defaultValues: { items: [
    { garmentType: 'ثوب', price: 250, attributes: { additions: 'جيب' } },
    { garmentType: 'ثوب', price: 300, attributes: { additions: 'زر', additions_images: ['a.jpg'] } },
    { garmentType: 'سروال', price: 80 },
  ] } });
  const { fields, remove, insert } = useFieldArray({ control, name: 'items' });
  const [at, setAt] = useState(1);
  picked = at;
  lines = () => getValues('items');
  const { removeLine, drop, undoBar } = usePieceUndo({ remove, insert, read: (i) => getValues(`items.${i}`), nameOf: (i) => `${getValues(`items.${i}.garmentType`)} ${i + 1}`, setPicked: setAt });
  return (
    <>
      <span data-testid="count">{fields.length}</span>
      <button type="button" onClick={() => removeLine(1)}>bin-1</button>
      <button type="button" onClick={() => removeLine(0)}>bin-0</button>
      <button type="button" onClick={() => drop(2)}>drop-2</button>
      {undoBar}
    </>
  );
}

describe('usePieceUndo', () => {
  it('removes at once and says which; «تراجع» puts it back where it was, with everything it had, and chooses it', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('bin-1'));
    expect(lines().map((l) => l.price)).toEqual([250, 80]);
    expect(picked, 'as before: the chosen place stays (the page keeps it within the lines)').toBe(1);
    expect(screen.getByRole('status').textContent).toContain('orders.fit.piece_removed:ثوب 2');
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.undo' }));
    expect(lines().map((l) => l.price)).toEqual([250, 300, 80]);
    expect(lines()[1].attributes).toEqual({ additions: 'زر', additions_images: ['a.jpg'] });
    expect(picked).toBe(1);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('the message goes after 6 seconds, and with it the undo', () => {
    vi.useFakeTimers();
    render(<Harness />);
    fireEvent.click(screen.getByText('bin-1'));
    act(() => { vi.advanceTimersByTime(5900); });
    expect(screen.getByRole('button', { name: 'orders.fit.undo' })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(200); });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByTestId('count').textContent).toBe('2');
  });

  it('a second delete replaces the first message; its undo brings back the second only', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('bin-1'));
    fireEvent.click(screen.getByText('bin-0'));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.undo' }));
    expect(lines().map((l) => l.price)).toEqual([250, 80]);
  });

  it('drop: the page\'s own removal (the urgent fee) says nothing', () => {
    render(<Harness />);
    fireEvent.click(screen.getByText('drop-2'));
    expect(lines()).toHaveLength(2);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
