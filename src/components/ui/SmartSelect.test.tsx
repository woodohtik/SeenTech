// @vitest-environment jsdom
import React from 'react';
import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('../../lib/direction', () => ({ useDirection: () => ({ t: (k: string) => k, dir: 'rtl' }) }));

import { SmartSelect } from './SmartSelect';

afterEach(() => cleanup());

// Headless UI watches the list's position when it closes; jsdom has no ResizeObserver.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

// seen-verticals-readiness-task.md Phase 0: a vertical that is not ready is
// listed with «قريباً» and cannot be chosen.
test('a disabled option shows its badge and cannot be chosen', async () => {
  const onChange = vi.fn();
  render(
    <SmartSelect
      value="mens_tailoring"
      onChange={onChange}
      options={[
        { value: 'mens_tailoring', label: 'خياطة رجالية' },
        { value: 'furniture', label: 'أثاث وتنجيد', disabled: true, badge: 'قريباً' },
      ]}
    />,
  );
  fireEvent.click(screen.getByRole('button'));
  const option = await screen.findByRole('option', { name: /أثاث وتنجيد/ });
  expect(option.getAttribute('aria-disabled')).toBe('true');
  expect(screen.getByText('قريباً')).toBeTruthy();
  fireEvent.click(option);
  expect(onChange).not.toHaveBeenCalled();
});

// seen-merchant-trial-test-2026-11-26.md, phase 3 item 8: in a long list
// (the customers), the "choose a customer..." line was the input's VALUE,
// so typing a name was added after it and found nothing.
const many = [
  { value: '', label: 'اختر عميل...' },
  ...Array.from({ length: 12 }, (_, i) => ({ value: `c${i}`, label: i === 7 ? 'فيصل' : `عميل ${i}` })),
];

test('with nothing chosen, the empty line is the hint, not the text in the box', () => {
  render(<SmartSelect value="" onChange={() => {}} options={many} />);
  const input = screen.getByRole('combobox') as HTMLInputElement;
  expect(input.value).toBe('');
  expect(input.placeholder).toBe('اختر عميل...');
});

test('typing a name finds it', async () => {
  render(<SmartSelect value="" onChange={() => {}} options={many} />);
  const input = screen.getByRole('combobox');
  fireEvent.change(input, { target: { value: 'فيصل' } });
  expect(await screen.findByRole('option', { name: 'فيصل' })).toBeTruthy();
});

test('a chosen customer shows their name', () => {
  render(<SmartSelect value="c7" onChange={() => {}} options={many} />);
  expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('فيصل');
});

// seen-splash-pickers-style-groups-google-signup-task.md, phase 2: an action
// row ("+ إنشاء عميل جديد") first in the list -- it calls its own handler and
// never changes the value. (Headless UI settles on the next tick; in jsdom a
// long list's rows are chosen by the keyboard -- a click doesn't reach them.)
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const key = async (k: string) => { fireEvent.keyDown(document.activeElement!, { key: k }); await tick(); };

const few = [
  { value: '', label: 'بلا تعيين' },
  { value: 't1', label: 'خياط أول' },
];

test('a short list: the action is the first row, and choosing it does not choose a value', async () => {
  const onChange = vi.fn(); const onSelect = vi.fn();
  render(<SmartSelect value="" onChange={onChange} options={few} action={{ label: 'إضافة خياط', onSelect }} />);
  fireEvent.click(screen.getByRole('button'));
  const rows = await screen.findAllByRole('option');
  expect(rows[0].textContent).toContain('إضافة خياط');
  expect(rows[1].textContent).toContain('بلا تعيين');
  fireEvent.click(rows[0]);
  expect(onSelect).toHaveBeenCalledWith('');
  expect(onChange).not.toHaveBeenCalled();
});

test('a short list: the arrow keys and Enter reach the action like any row', async () => {
  const onChange = vi.fn(); const onSelect = vi.fn();
  render(<SmartSelect value="t1" onChange={onChange} options={few} action={{ label: 'إضافة خياط', onSelect }} />);
  fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowDown' });
  await tick();
  await key('Home');
  await key('Enter');
  expect(onSelect).toHaveBeenCalledWith('');
  expect(onChange).not.toHaveBeenCalled();
});

test('a long list: the action stays first whatever is typed, and gets the typed text', async () => {
  const onChange = vi.fn(); const onSelect = vi.fn();
  render(<SmartSelect value="" onChange={onChange} options={many} action={{ label: 'إنشاء عميل جديد', onSelect }} />);
  const input = screen.getByRole('combobox');
  input.focus();
  fireEvent.change(input, { target: { value: 'فيصل' } });
  await tick();
  const rows = screen.getAllByRole('option');
  expect(rows[0].textContent).toContain('إنشاء عميل جديد');
  expect(rows[1].textContent).toContain('فيصل');
  await key('Home');
  await key('Enter');
  expect(onSelect).toHaveBeenCalledWith('فيصل');
  expect(onChange).not.toHaveBeenCalled();
});

test('a long list: typing a name and pressing Enter picks the name found, not the action', async () => {
  const onChange = vi.fn(); const onSelect = vi.fn();
  render(<SmartSelect value="" onChange={onChange} options={many} action={{ label: 'إنشاء عميل جديد', onSelect }} />);
  const input = screen.getByRole('combobox');
  input.focus();
  fireEvent.change(input, { target: { value: 'فيصل' } });
  await tick();
  // The name found is the one lit, not the action above it.
  expect(screen.getAllByRole('option')[1].className).toContain('bg-brand/10');
  expect(screen.getAllByRole('option')[0].className).not.toContain('bg-brand/10');
  await key('Enter');
  expect(onChange).toHaveBeenCalledWith('c7');
  expect(onSelect).not.toHaveBeenCalled();
});

test('a long list, nothing found: a second row «create: <the text>» passes the text on', async () => {
  const onChange = vi.fn(); const onSelect = vi.fn();
  render(
    <SmartSelect value="" onChange={onChange} options={many}
      action={{ label: 'إنشاء عميل جديد', onSelect, emptyLabel: (q) => `إنشاء عميل: ${q}` }} />,
  );
  const input = screen.getByRole('combobox');
  input.focus();
  fireEvent.change(input, { target: { value: 'سلمان' } });
  await tick();
  const rows = screen.getAllByRole('option');
  expect(rows[0].textContent).toContain('إنشاء عميل جديد');
  expect(rows[1].textContent).toContain('إنشاء عميل: سلمان');
  await key('End');
  await key('Enter');
  expect(onSelect).toHaveBeenCalledWith('سلمان');
  expect(onChange).not.toHaveBeenCalled();
});

test('without an action, the list is exactly as before (no extra row)', async () => {
  render(<SmartSelect value="" onChange={() => {}} options={few} />);
  fireEvent.click(screen.getByRole('button'));
  expect(await screen.findAllByRole('option')).toHaveLength(2);
});

// seen-showcase-shop-task.md: a cloth with its picture shows it beside its name in the order's fabric list,
// in the short list and in the long one (over 10, the combobox); a cloth without one shows its name alone.
test.each([3, 12])('an option with a picture shows it beside its name (%i options)', async (n) => {
  const options = Array.from({ length: n }, (_, i) => ({ value: `f${i}`, label: `قماش ${i}`, ...(i === 1 ? { image: '/assets/showcase/fab-101.webp' } : {}) }));
  render(<SmartSelect value="" onChange={() => {}} options={options} placeholder="اختر قماش..." />);
  if (n > 10) fireEvent.focus(screen.getByRole('combobox'));
  fireEvent.click(n > 10 ? screen.getByRole('button') : screen.getByRole('button'));
  const withPicture = await screen.findByRole('option', { name: /قماش 1$/ });
  const img = withPicture.querySelector('img');
  expect(img?.getAttribute('src')).toBe('/assets/showcase/fab-101.webp');
  expect(img?.getAttribute('alt')).toBe('');
  expect(screen.getByRole('option', { name: /قماش 0$/ }).querySelector('img')).toBeNull();
});

// Golden 05, 29 December 2026 and 1 January 2027: «قص القماش» chosen, and the closed list stayed over «المقاسات ناقصة»
// with nothing to see, taking every press on «كمّل على أي حال». Headless UI ends a close only when its animation does.
describe('a closed list goes, whatever its animation does', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
  const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const neverEnding = () => {
    vi.useFakeTimers();
    class NeverEnds { playState = 'running'; finished = new Promise<void>(() => {}); }
    vi.stubGlobal('CSSTransition', NeverEnds);
    Element.prototype.getAnimations ??= () => [];
    vi.spyOn(Element.prototype, 'getAnimations').mockImplementation(() => [new NeverEnds() as unknown as Animation]);
  };
  // The list with a search chooses on the press itself, the short one on the click.
  const choose = (name: string) => { const row = screen.getByRole('option', { name }); fireEvent.mouseDown(row); fireEvent.click(row); };
  const few = ['measuring', 'cutting', 'ready'].map((v) => ({ value: v, label: v }));

  test.each([['the short list', few, 'cutting'], ['the list with a search', many, 'فيصل']])('%s: chosen, gone, and it opens again', async (_name, options, pick) => {
    neverEnding();
    const onChange = vi.fn();
    render(<SmartSelect value={options[0].value} onChange={onChange} options={options} />);
    for (let round = 1; round <= 2; round++) {
      fireEvent.click(screen.getByRole('button'));
      await pass(50);
      choose(pick);
      expect(onChange).toHaveBeenCalledTimes(round);
      await pass(1000);
      expect(document.querySelector('[role="listbox"]'), `round ${round}`).toBeNull();
    }
  });

  test('what was typed is forgotten with it: the next opening shows every name', async () => {
    neverEnding();
    render(<SmartSelect value="" onChange={() => {}} options={many} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'فيصل' } });
    await pass(50);
    choose('فيصل');
    await pass(1000);
    fireEvent.click(screen.getByRole('button'));
    await pass(50);
    expect(screen.getAllByRole('option').length).toBe(many.length);
  });
});
