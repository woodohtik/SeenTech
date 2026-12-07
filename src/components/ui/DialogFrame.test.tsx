// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DialogFrame } from './DialogFrame';

// seen-ui-responsive-alignment-audit-task.md, finding 03 (critical): a window
// is a dialog (role, aria-modal, its title), focus goes into it, Esc closes it,
// focus comes back to what opened it, and the page behind is inert.
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

function Harness({ onClose, closeOnOutside }: { onClose?: () => void; closeOnOutside?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div id="root">
      <button onClick={() => setOpen(true)}>فتح</button>
      {open && (
        <DialogFrame onClose={() => { onClose?.(); setOpen(false); }} labelledBy="t" id="win" closeOnOutside={closeOnOutside}>
          <h2 id="t">أمر شراء</h2>
          <input aria-label="الكمية" />
        </DialogFrame>
      )}
    </div>
  );
}

describe('DialogFrame', () => {
  it('is a labelled modal dialog, with focus inside', () => {
    render(<Harness />, { container: document.body.appendChild(document.createElement('div')) });
    fireEvent.click(screen.getByText('فتح'));
    const dialog = screen.getByRole('dialog', { name: 'أمر شراء' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('focus stays in it; Esc closes it and focus returns to the opener', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />, { container: document.body.appendChild(document.createElement('div')) });
    const opener = screen.getByText('فتح');
    opener.focus();
    fireEvent.click(opener);
    // Focus wandering to the page behind comes back into the window.
    opener.focus();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(opener);
  });

  // seen-thobe-tap-style-prefs-task.md (7 December): a window whose choices are saved as they are made may ask for it.
  it('a tap outside does not close it, unless the window asks (closeOnOutside); a tap inside never does', () => {
    const onClose = vi.fn();
    const first = render(<Harness onClose={onClose} />, { container: document.body.appendChild(document.createElement('div')) });
    fireEvent.click(screen.getByText('فتح'));
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement!);
    expect(onClose).not.toHaveBeenCalled();
    first.unmount();

    render(<Harness onClose={onClose} closeOnOutside />, { container: document.body.appendChild(document.createElement('div')) });
    fireEvent.click(screen.getByText('فتح'));
    const dialog = screen.getByRole('dialog');
    expect(dialog.id).toBe('win');
    fireEvent.mouseDown(dialog);
    fireEvent.mouseDown(screen.getByLabelText('الكمية'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

it('a confirmation box inside the app (aria-modal) can still take focus', () => {
  render(<Harness />, { container: document.body.appendChild(document.createElement('div')) });
  fireEvent.click(screen.getByText('فتح'));
  const confirmBox = document.getElementById('root')!.appendChild(document.createElement('div'));
  confirmBox.setAttribute('aria-modal', 'true');
  const yes = confirmBox.appendChild(document.createElement('button'));
  yes.focus();
  expect(document.activeElement).toBe(yes);
  // Its Esc is its own: the window under it stays open.
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole('dialog', { name: 'أمر شراء' })).toBeTruthy();
});

// seen-quick-start-and-no-scroll-order-task.md, phase 3: the order's photos window keeps
// its content alive while closed -- in the page, hidden, and no dialog until it opens.
it('open={false}: mounted and hidden, not a dialog, deaf to Esc; then it opens as any window', () => {
  const onClose = vi.fn();
  function Kept() {
    const [open, setOpen] = useState(false);
    return (
      <div id="root">
        <button onClick={() => setOpen(true)}>فتح</button>
        <DialogFrame open={open} onClose={() => { onClose(); setOpen(false); }} labelledBy="k">
          <h2 id="k">صور</h2>
          <input aria-label="ملف" />
        </DialogFrame>
      </div>
    );
  }
  render(<Kept />, { container: document.body.appendChild(document.createElement('div')) });
  const input = screen.getByLabelText('ملف');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect((input.closest('[hidden]') as HTMLElement | null)?.hidden).toBe(true);
  expect(document.activeElement).not.toBe(input);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('فتح'));
  expect(screen.getByRole('dialog', { name: 'صور' }).contains(document.activeElement)).toBe(true);
  expect(screen.getByLabelText('ملف')).toBe(input);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByLabelText('ملف')).toBe(input);
});
