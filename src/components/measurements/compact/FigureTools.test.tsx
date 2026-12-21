// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { FigureTools } from './FigureTools';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-piece-measure-fit-screen-task.md, phase 3-أ, item 7: «رسومي» on a computer has no preferences box, so
// its heading's buttons are in the measurements' top line, and «إضافات وتطريز» opens a small box with the
// piece's two free fields.
afterEach(cleanup);

function Extras({ onAll = vi.fn(), noParts = false }) {
  const count = noParts ? undefined : 6;
  const [additions, setAdditions] = useState('');
  return (
    <>
      <FigureTools count={count} onAll={onAll} extrasFilled={!!additions}
        extras={<input aria-label="additions" value={additions} onChange={(e) => setAdditions(e.target.value)} />} />
      <p data-testid="kept">{additions}</p>
    </>
  );
}
const button = () => document.querySelector('[data-extras-button]') as HTMLButtonElement;
const box = () => document.querySelector('[data-extras-box]');

describe('the preferences\' buttons in the measurements\' top line', () => {
  it('«التفضيلات (العدد)» and «عرض كل الخيارات», which opens the whole list', () => {
    const onAll = vi.fn();
    render(<Extras onAll={onAll} />);
    expect(document.querySelector('[data-prefs-count]')!.textContent).toBe('orders.fit.prefs_short:6');
    fireEvent.click(document.querySelector('[data-prefs-all]')!);
    expect(onAll).toHaveBeenCalledTimes(1);
  });

  it('a thobe with no parts to choose has «إضافات وتطريز» alone', () => {
    render(<Extras noParts />);
    expect(document.querySelector('[data-prefs-count]')).toBeNull();
    expect(document.querySelector('[data-prefs-all]')).toBeNull();
    expect(button()).toBeTruthy();
  });

  it('«إضافات وتطريز» opens a small box with the fields; what is typed is kept as it is typed, and the button says there is something', () => {
    render(<Extras />);
    expect(box()).toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button());
    expect(box()!.getAttribute('role')).toBe('dialog');
    expect(button().getAttribute('aria-expanded')).toBe('true');
    const field = screen.getByLabelText('additions') as HTMLInputElement;
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'جيب إضافي' } });
    expect(screen.getByTestId('kept').textContent).toBe('جيب إضافي');
    expect(button().hasAttribute('data-has-extras')).toBe(true);
    // «تم» closes it; nothing is lost, and the focus is back on the button.
    fireEvent.click(screen.getByText('measurements.style_tap.done'));
    expect(box()).toBeNull();
    expect(screen.getByTestId('kept').textContent).toBe('جيب إضافي');
    expect(document.activeElement).toBe(button());
  });

  it('Esc closes the box only (the key does not reach the page under it); so does a press outside, and a second press on the button', () => {
    const onPageKey = vi.fn();
    window.addEventListener('keydown', onPageKey);
    render(<Extras />);
    fireEvent.click(button());
    fireEvent.keyDown(screen.getByLabelText('additions'), { key: 'Escape' });
    expect(box()).toBeNull();
    expect(onPageKey).not.toHaveBeenCalled();
    window.removeEventListener('keydown', onPageKey);

    fireEvent.click(button());
    expect(box()).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(box()).toBeNull();

    fireEvent.click(button());
    fireEvent.pointerDown(button());
    fireEvent.click(button());
    expect(box()).toBeNull();
  });
});

// seen-order-inline-customer-task.md, item 3: «إضافات أخرى» has a camera, whose photos open in a window of their own
// (on <body>, outside the box). Pressing in that window, or its Esc, is the window's: the box stays, and the photos with it.
describe('a window opened from the box', () => {
  function WithWindow() {
    const [open, setOpen] = useState(false);
    return (
      <FigureTools extras={(
        <>
          <input aria-label="additions" />
          <button type="button" onClick={() => setOpen(true)}>camera</button>
          {open && createPortal(<div role="dialog" aria-label="photos"><button type="button">take</button></div>, document.body)}
        </>
      )} />
    );
  }
  it('a press and an Esc in it leave the box open', () => {
    render(<WithWindow />);
    fireEvent.click(button());
    fireEvent.click(screen.getByText('camera'));
    fireEvent.pointerDown(screen.getByText('take'));
    expect(box(), 'a press in the photos\' window').toBeTruthy();
    fireEvent.keyDown(screen.getByText('take'), { key: 'Escape' });
    expect(box(), 'its Esc').toBeTruthy();
    fireEvent.pointerDown(document.body);
    expect(box(), 'a press outside both still closes it').toBeNull();
  });
});
