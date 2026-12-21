// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { readFileSync } from 'node:fs';
import { NumberField, parseNumberText, type NumberKind } from './NumberField';
import { NumberFieldControl } from './NumberFieldControl';

// seen-order-speed-number-fields-task.md, phase 3: one number field for the whole app.
afterEach(cleanup);

function Live({ start = null, kind = 'money', spy, ...rest }: { start?: number | null; kind?: NumberKind; spy?: (n: number | null) => void } & Record<string, any>) {
  const [v, setV] = useState<number | null>(start);
  return (
    <>
      <NumberField aria-label="n" value={v} kind={kind} onValueChange={(n) => { setV(n); spy?.(n); }} {...rest} />
      <output data-testid="v">{String(v)}</output>
    </>
  );
}
const field = () => screen.getByLabelText('n') as HTMLInputElement;
const value = () => screen.getByTestId('v').textContent;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });

describe('NumberField', () => {
  it('a text field with the right keyboard, left to right, no arrows', () => {
    render(<Live kind="money" />);
    expect(field().type).toBe('text');
    expect(field().inputMode).toBe('decimal');
    expect(field().dir).toBe('ltr');
    cleanup();
    render(<Live kind="integer" />);
    expect(field().inputMode).toBe('numeric');
  });

  it('0 or nothing, not typed: empty, with the placeholder (0.00 for money, 0 otherwise)', () => {
    render(<Live start={0} kind="money" />);
    expect(field().value).toBe('');
    expect(field().placeholder).toBe('0.00');
    cleanup();
    render(<Live start={null} kind="quantity" />);
    expect(field().value).toBe('');
    expect(field().placeholder).toBe('0');
  });

  it('a number in it is shown', () => {
    render(<Live start={1} kind="quantity" />);
    expect(field().value).toBe('1');
    cleanup();
    render(<Live start={15} kind="percent" />);
    expect(field().value).toBe('15');
  });

  it('keepZero: a 0 that means something (0 = بلا حد) stays written', () => {
    render(<Live start={0} kind="integer" keepZero />);
    expect(field().value).toBe('0');
  });

  it('the text stays as typed: cleared stays empty, 5 is 5, 12. waits', () => {
    render(<Live start={7} />);
    fireEvent.focus(field());
    type('');
    expect(field().value).toBe('');
    expect(value()).toBe('null');
    type('5');
    expect(field().value).toBe('5');
    expect(value()).toBe('5');
    type('12.');
    expect(field().value).toBe('12.');
    expect(value()).toBe('12');
    type('12.5');
    expect(value()).toBe('12.5');
  });

  it('Arabic and Persian digits become Latin; ٫ and , become .', () => {
    render(<Live />);
    fireEvent.focus(field());
    type('٥٠');
    expect(field().value).toBe('50');
    expect(value()).toBe('50');
    type('۱۲٫۵');
    expect(field().value).toBe('12.5');
    type('7,25');
    expect(field().value).toBe('7.25');
  });

  it('any other character is not written', () => {
    render(<Live start={4} />);
    fireEvent.focus(field());
    type('4a');
    expect(field().value).toBe('4');
    type('1.2.3');
    expect(field().value).toBe('1.23');
    type('-3');
    expect(field().value).toBe('3');
    cleanup();
    render(<Live kind="integer" />);
    fireEvent.focus(field());
    type('2.5');
    expect(field().value).toBe('2');
  });

  it('focus selects the whole number', () => {
    render(<Live start={150} />);
    const select = vi.spyOn(field(), 'select');
    fireEvent.focus(field());
    expect(select).toHaveBeenCalled();
  });

  it('min, max and decimals apply on leaving, not on each key', () => {
    render(<Live min={1} max={100} />);
    fireEvent.focus(field());
    type('250');
    expect(value()).toBe('250');
    fireEvent.blur(field());
    expect(value()).toBe('100');
    expect(field().value).toBe('100');
    fireEvent.focus(field());
    type('0.004');
    fireEvent.blur(field());
    expect(value()).toBe('1');
    cleanup();
    render(<Live kind="money" />);
    fireEvent.focus(field());
    type('3.14159');
    fireEvent.blur(field());
    expect(value()).toBe('3.14');
    expect(field().value).toBe('3.14');
  });

  it('a value set from outside (the «مدفوع» button) shows; cleared from outside, empty', () => {
    function Outside() {
      const [v, setV] = useState<number | null>(0);
      return (
        <>
          <NumberField aria-label="n" value={v} kind="money" onValueChange={setV} />
          <button onClick={() => setV(320)}>paid</button>
          <button onClick={() => setV(0)}>unpaid</button>
        </>
      );
    }
    render(<Outside />);
    fireEvent.click(screen.getByText('paid'));
    expect(field().value).toBe('320');
    fireEvent.click(screen.getByText('unpaid'));
    expect(field().value).toBe('');
  });

  it('cleared, and the parent keeps its number (a quantity): the number comes back on leaving', () => {
    function Keeps() {
      const [v, setV] = useState<number | null>(2);
      return <NumberField aria-label="n" value={v} kind="integer" onValueChange={(n) => { if (n !== null) setV(n); }} />;
    }
    render(<Keeps />);
    fireEvent.focus(field());
    type('');
    expect(field().value).toBe('');
    fireEvent.blur(field());
    expect(field().value).toBe('2');
  });

  it('a parent that refuses what was typed (0 pieces): its own number comes back on leaving', () => {
    function Refuses() {
      const [v, setV] = useState<number | null>(3);
      return <NumberField aria-label="n" value={v} kind="integer" keepZero onValueChange={(n) => { if (n !== null && n >= 1) setV(n); }} />;
    }
    render(<Refuses />);
    fireEvent.focus(field());
    type('0');
    fireEvent.blur(field());
    expect(field().value).toBe('3');
  });

  it('a minus only where the field allows one (a stock delta): -٥ is -5; elsewhere it is dropped', () => {
    const onValueChange = vi.fn();
    render(<NumberField aria-label="n" value={null} kind="quantity" negative onValueChange={onValueChange} />);
    fireEvent.change(field(), { target: { value: '-٥' } });
    expect(field().value).toBe('-5');
    expect(onValueChange).toHaveBeenLastCalledWith(-5);
    fireEvent.change(field(), { target: { value: '-' } });
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    fireEvent.change(field(), { target: { value: '5-2' } });
    expect(field().value).toBe('52');
    cleanup();
    render(<NumberField aria-label="n" value={null} kind="quantity" onValueChange={() => {}} />);
    fireEvent.change(field(), { target: { value: '-5' } });
    expect(field().value).toBe('5');
  });

  it('the mouse wheel does not change the number', () => {
    render(<Live start={10} />);
    fireEvent.focus(field());
    fireEvent.wheel(field(), { deltaY: 100 });
    expect(value()).toBe('10');
  });

  it('invalid: aria-invalid like FormField', () => {
    render(<Live invalid />);
    expect(field().getAttribute('aria-invalid')).toBe('true');
  });

  it('16px on phones', () => {
    render(<Live className="text-sm" />);
    expect(field().className).toMatch(/(^|\s)max-lg:text-base(\s|$)/);
  });

  it('parseNumberText', () => {
    expect(parseNumberText('')).toBeNull();
    expect(parseNumberText('.')).toBeNull();
    expect(parseNumberText('12.')).toBe(12);
    expect(parseNumberText('٣٫٥')).toBe(3.5);
  });
});

// The startup budget went red (258.9KB of 250KB): NumberField reaches the sign-in screen through IconInput, and its
// react-hook-form wrapper brought the whole library into the startup chunk. The wrapper has its own file.
it('NumberField does not import react-hook-form (the wrapper is NumberFieldControl.tsx)', () => {
  expect(readFileSync('src/components/ui/NumberField.tsx', 'utf8')).not.toMatch(/from 'react-hook-form'/);
  expect(readFileSync('src/components/ui/IconInput.tsx', 'utf8')).not.toMatch(/NumberFieldControl|react-hook-form/);
});

describe('NumberFieldControl (react-hook-form)', () => {
  it('reads and writes the form\'s number; the form keeps 0 while the field shows empty', () => {
    let read: () => any = () => undefined;
    function Form() {
      const { control, getValues } = useForm<{ paid: number }>({ defaultValues: { paid: 0 } });
      read = getValues;
      return <NumberFieldControl aria-label="n" control={control} name="paid" kind="money" />;
    }
    render(<Form />);
    expect(field().value).toBe('');
    expect(read().paid).toBe(0);
    fireEvent.focus(field());
    type('٢٠٠');
    expect(read().paid).toBe(200);
    type('');
    fireEvent.blur(field());
    expect(read().paid).toBe(0);
  });
});
