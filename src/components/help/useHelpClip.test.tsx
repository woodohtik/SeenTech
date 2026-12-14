// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ modules: ['pos', 'orders'] }) }));
vi.mock('./HelpClipPopover', () => ({ default: () => null }));
vi.mock('./HelpClipModal', () => ({ default: () => null }));

import { HelpClipHost, useHelpClipHost, useHelpClipSettings } from './HelpClipHost';
import { useHelpClip } from './useHelpClip';
import { readPrefs, writePrefs } from './helpClipPrefs';
import type { ClipId } from './helpClips';

// seen-help-clips-task.md, phase 3: «useHelpClip.test.tsx» -- the timing, the two plays, the
// cases it never opens in, and the phone's long press.
beforeAll(() => {
  // jsdom 26 has no PointerEvent: a mouse event that says what pressed it.
  if (!('PointerEvent' in window)) {
    class PE extends MouseEvent { pointerType: string; constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerType = init.pointerType ?? 'mouse'; } }
    (window as any).PointerEvent = PE;
  }
});
beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.className = ''; document.querySelectorAll('[data-extra]').forEach((e) => e.remove()); });

const onClick = vi.fn();
function Target({ id = 'orders' }: { id?: ClipId }) {
  const help = useHelpClip(id);
  return <button type="button" {...help.props} onClick={onClick} data-badge={String(help.badge)}>target</button>;
}
function Probe() {
  const host = useHelpClipHost();
  const settings = useHelpClipSettings();
  return (
    <>
      <output data-testid="open">{host?.open ? `${host.open.id}:${host.open.mode}` : ''}</output>
      <button type="button" onClick={() => host?.popEnter()}>enter-clip</button>
      <button type="button" onClick={() => host?.looped('orders')}>looped</button>
      <button type="button" onClick={() => settings?.resetAll()}>reset</button>
    </>
  );
}
const mount = (can: (k: string) => boolean = () => true) => render(
  <MemoryRouter><HelpClipHost userId="u1" can={can}><Target /><Probe /></HelpClipHost></MemoryRouter>,
);
const target = () => screen.getByText('target');
const open = () => screen.getByTestId('open').textContent;
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('hovering: open after 0.7 s, close 0.25 s after leaving', () => {
  it('opens at 700 ms, not before', () => {
    mount();
    fireEvent.mouseEnter(target());
    wait(699);
    expect(open()).toBe('');
    wait(1);
    expect(open()).toBe('orders:pop');
  });

  it('a mouse passing by (gone before 700 ms) opens nothing', () => {
    mount();
    fireEvent.mouseEnter(target());
    wait(500);
    fireEvent.mouseLeave(target());
    wait(2_000);
    expect(open()).toBe('');
  });

  it('closes 250 ms after the mouse leaves, unless it went onto the clip', () => {
    mount();
    fireEvent.mouseEnter(target());
    wait(700);
    fireEvent.mouseLeave(target());
    wait(249);
    expect(open()).toBe('orders:pop');
    wait(1);
    expect(open()).toBe('');

    fireEvent.mouseEnter(target());
    wait(700);
    fireEvent.mouseLeave(target());
    fireEvent.click(screen.getByText('enter-clip'));
    wait(1_000);
    expect(open()).toBe('orders:pop');
  });

  it('Esc closes it', () => {
    mount();
    fireEvent.mouseEnter(target());
    wait(700);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(open()).toBe('');
  });

  it('pressing the button (a click) means no clip: the person knows what they want', () => {
    mount();
    fireEvent.mouseEnter(target());
    fireEvent.pointerDown(target(), { pointerType: 'mouse', buttons: 1 });
    wait(2_000);
    expect(open()).toBe('');
  });
});

describe('it never gets in the way', () => {
  it('after two whole plays: the ▶ instead, and hovering opens nothing; «إعادة إظهار الكل» brings it back', () => {
    mount();
    fireEvent.click(screen.getByText('looped'));
    expect(readPrefs('u1').plays.orders).toBe(1);
    expect(target().dataset.badge).toBe('false');
    fireEvent.click(screen.getByText('looped'));
    expect(target().dataset.badge).toBe('true');
    fireEvent.mouseEnter(target());
    wait(1_000);
    expect(open()).toBe('');

    fireEvent.mouseLeave(target());
    fireEvent.click(screen.getByText('reset'));
    expect(target().dataset.badge).toBe('false');
    fireEvent.mouseEnter(target());
    wait(700);
    expect(open()).toBe('orders:pop');
  });

  it('«لا تظهر عند التمرير» for this clip: the ▶ only', () => {
    writePrefs('u1', { enabled: true, plays: {}, off: { orders: true } });
    mount();
    expect(target().dataset.badge).toBe('true');
    fireEvent.mouseEnter(target());
    wait(1_000);
    expect(open()).toBe('');
  });

  it('the switch in «تفضيلاتي» off: nothing on hover, and no ▶ either', () => {
    writePrefs('u1', { enabled: false, plays: { orders: 2 }, off: {} });
    mount();
    expect(target().dataset.badge).toBe('false');
    fireEvent.mouseEnter(target());
    wait(1_000);
    expect(open()).toBe('');
  });

  it('not while the guided tour runs', () => {
    document.body.classList.add('driver-active');
    mount();
    fireEvent.mouseEnter(target());
    wait(1_000);
    expect(open()).toBe('');
  });

  it('not over an open window', () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.dataset.extra = '';
    document.body.appendChild(dialog);
    mount();
    fireEvent.mouseEnter(target());
    wait(1_000);
    expect(open()).toBe('');
  });

  it('not while dragging (a button held down coming in)', () => {
    mount();
    fireEvent.mouseEnter(target(), { buttons: 1 });
    wait(1_000);
    expect(open()).toBe('');
  });

  it('someone without the section\'s permission: no clip, nothing on the element', () => {
    mount(() => false);
    expect(target().hasAttribute('data-help')).toBe(false);
    fireEvent.mouseEnter(target());
    wait(1_000);
    expect(open()).toBe('');
  });

  it('a whole play is counted for that person', () => {
    mount();
    expect(target().getAttribute('data-help')).toBe('orders');
    fireEvent.click(screen.getByText('looped'));
    expect(readPrefs('u1').plays).toEqual({ orders: 1 });
    expect(readPrefs('u2').plays).toEqual({});
  });
});

describe('the phone: a long press opens the clip, a short one is the button\'s', () => {
  it('held 500 ms: the clip from below, and the press does not also press the button', () => {
    onClick.mockClear();
    mount();
    fireEvent.pointerDown(target(), { pointerType: 'touch' });
    wait(499);
    expect(open()).toBe('');
    wait(1);
    expect(open()).toBe('orders:sheet');
    fireEvent.pointerUp(target(), { pointerType: 'touch' });
    fireEvent.click(target());
    expect(onClick).not.toHaveBeenCalled();
  });

  it('a short tap goes to the button', () => {
    onClick.mockClear();
    mount();
    fireEvent.pointerDown(target(), { pointerType: 'touch' });
    wait(200);
    fireEvent.pointerUp(target(), { pointerType: 'touch' });
    fireEvent.click(target());
    wait(1_000);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(open()).toBe('');
  });
});
