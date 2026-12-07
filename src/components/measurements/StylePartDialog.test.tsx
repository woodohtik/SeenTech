// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import StylePartDialog from './StylePartDialog';
import { PART_VIEWBOX, type StylePartKey } from './figureStyleZones';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${Object.values(o).join(',')}` : k), i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-thobe-tap-style-prefs-task.md, phase 1 item 4 (the founder's decision of 7 December): a part's options in a window.
afterEach(cleanup);
const group = (key: string) => screen.queryByRole('group', { name: `measurements.style_group.${key}` });

function Harness({ part = 'neck', initial = {}, onChange = () => {}, onClose = () => {} }: { part?: StylePartKey; initial?: Record<string, string>; onChange?: (k: string, v: string) => void; onClose?: () => void }) {
  const [v, setV] = useState<Record<string, string>>(initial);
  return <StylePartDialog id="win" part={part} values={v} styleRows={[]} onClose={onClose} onChange={(k, val) => { onChange(k, val); setV((p) => ({ ...p, [k]: val })); }} />;
}

describe('a part\'s window', () => {
  it('a modal window named «تفضيلات {الجزء}», over the page, with the part\'s groups only', () => {
    render(<Harness part="chest" />);
    const win = screen.getByRole('dialog');
    expect(win.id).toBe('win');
    expect(win.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(win.getAttribute('aria-labelledby')!)!.textContent).toBe('measurements.style_tap.part_title:measurements.style_part.chest');
    expect(win.parentElement!.parentElement).toBe(document.body);
    expect(group('chestStyle') && group('pocketShape') && group('pocketType')).toBeTruthy();
    expect(group('collarType')).toBeNull();
    expect(group('cuttingType')).toBeNull();
  });

  it.each(Object.keys(PART_VIEWBOX) as StylePartKey[])('%s: the part enlarged on the same thobe', (part) => {
    render(<Harness part={part} />);
    expect(document.querySelector('[data-style-preview] svg')!.getAttribute('viewBox')).toBe(PART_VIEWBOX[part]);
  });

  it('a choice is saved at once, the close-up is drawn with it, and the window stays open', () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(<Harness onChange={onChange} onClose={onClose} />);
    expect(document.querySelector('[data-style-preview] [data-collar="classic"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    expect(onChange).toHaveBeenCalledWith('collarType', 'classic');
    expect(document.querySelector('[data-style-preview] [data-collar="classic"]')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('the padding has no shape on the thobe: named under the close-up', () => {
    render(<Harness initial={{ collarPadding: 'hard' }} />);
    expect(document.querySelector('[data-style-preview]')!.textContent).toContain('measurements.style.collarPadding.hard');
  });

  it('«مسح تفضيلات {الجزء}» takes the part\'s choices back and leaves the window open', () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(<Harness part="sleeve" initial={{ cuffStyle: 'button' }} onChange={onChange} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.clear_part:measurements.style_part.sleeve' }));
    expect(onChange.mock.calls).toEqual([['cuffStyle', ''], ['cuffType', ''], ['shoulderStyle', '']]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('«تم», ×, Esc and a tap outside each close it; a tap inside does not', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const win = screen.getByRole('dialog');
    fireEvent.mouseDown(win);
    fireEvent.mouseDown(screen.getByRole('group', { name: 'measurements.style_group.collarType' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.done' }));
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style_tap.close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.mouseDown(win.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(4);
  });

  it('on a phone it comes up from the bottom, full width, at most 90% of the screen, scrolling inside; two columns from 700px', () => {
    render(<Harness />);
    const win = screen.getByRole('dialog');
    expect(win.parentElement!.className).toContain('items-end');
    expect(win.parentElement!.className).toContain('min-[700px]:items-center');
    expect(win.className).toContain('w-full');
    expect(win.className).toContain('max-h-[90dvh]');
    expect(win.className).toContain('max-w-[780px]');
    const body = document.querySelector('[data-style-preview]')!.parentElement!;
    expect(body.className).toContain('overflow-y-auto');
    expect(body.className).toContain('min-[700px]:grid-cols-[240px_minmax(0,1fr)]');
  });
});
