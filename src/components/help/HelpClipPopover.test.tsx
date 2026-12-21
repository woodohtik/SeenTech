// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('./clips/ClipPlayer', () => ({ ClipPlayer: (p: { onLoop?: (n: number) => void }) => <button type="button" onClick={() => p.onLoop?.(1)}>played</button> }));
// The clip's entry as public/help-clips/manifest.json gives it (fetched on the first hover).
vi.mock('./clips/manifest', async (actual) => ({
  ...(await actual<typeof import('./clips/manifest')>()),
  loadClip: () => Promise.resolve({ file: 'x.0a1b2c3d.mp4', poster: 'x.0a1b2c3d.jpg', duration: 12.4, steps: [{ capKey: 'a', at: 0.4 }], recordedAt: '2026-12-15', appCommit: 'abc', watch: [] }),
}));

import HelpClipPopover, { placePopover } from './HelpClipPopover';
import HelpClipModal from './HelpClipModal';

// seen-help-clips-task.md, phase 1 «HelpClipPopover.tsx» and «HelpClipModal.tsx».
afterEach(cleanup);
const size = { w: 380, h: 330 };
const vp = { w: 1440, h: 900 };

describe('where the clip opens', () => {
  it('beside a section of the sidebar, on the content\'s side (right-to-left: to its left)', () => {
    expect(placePopover({ left: 1200, right: 1420, top: 300, bottom: 344 }, size, vp, 'side', 'rtl')).toEqual({ left: 808, top: 290 });
  });
  it('left-to-right: to its right', () => {
    expect(placePopover({ left: 20, right: 240, top: 300, bottom: 344 }, size, vp, 'side', 'ltr')).toEqual({ left: 252, top: 290 });
  });
  it('under a button, its end edge on the button\'s', () => {
    expect(placePopover({ left: 1000, right: 1200, top: 100, bottom: 144 }, size, vp, 'below', 'rtl')).toEqual({ left: 820, top: 154 });
    expect(placePopover({ left: 100, right: 300, top: 100, bottom: 144 }, size, vp, 'below', 'ltr')).toEqual({ left: 100, top: 154 });
  });
  it('always inside the screen, 12px from its edges', () => {
    expect(placePopover({ left: 1200, right: 1420, top: 820, bottom: 864 }, size, vp, 'side', 'rtl')).toEqual({ left: 808, top: 900 - 330 - 12 });
    expect(placePopover({ left: 5, right: 200, top: 100, bottom: 144 }, size, vp, 'below', 'rtl')).toEqual({ left: 12, top: 154 });
  });
});

describe('the clip on hover', () => {
  const props = () => ({ id: 'orders' as const, title: 'الطلبات', el: null, off: false, onOff: vi.fn(), onEnter: vi.fn(), onLeave: vi.fn(), onLoop: vi.fn(), onExpand: vi.fn(), onClose: vi.fn() });

  it('its title and length, the player, «تكبير», «من الأول» and «لا تظهر عند التمرير»; a panel, not a window that locks the page', async () => {
    const p = props();
    render(<HelpClipPopover {...p} />);
    const panel = screen.getByRole('dialog', { name: 'الطلبات' });
    expect(panel.getAttribute('aria-modal')).toBeNull();
    expect(await screen.findByText(/^0:1\d$/)).toBeTruthy();
    fireEvent.click(screen.getByText('played'));
    expect(p.onLoop).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('button', { name: /help\.clips\.expand/ }));
    expect(p.onExpand).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'help.clips.dont_show' }));
    expect(p.onOff).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'help.clips.close' }));
    expect(p.onClose).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /help\.clips\.again/ })).toBeTruthy();
  });

  it('the mouse on it keeps it; leaving it closes it (the host waits 250 ms)', () => {
    const p = props();
    render(<HelpClipPopover {...p} />);
    fireEvent.mouseEnter(screen.getByRole('dialog'));
    fireEvent.mouseLeave(screen.getByRole('dialog'));
    expect(p.onEnter).toHaveBeenCalled();
    expect(p.onLeave).toHaveBeenCalled();
  });
});

describe('the big clip and the phone\'s sheet', () => {
  it('a window (ui/DialogFrame): Esc and a tap outside close it', () => {
    const onClose = vi.fn();
    render(<HelpClipModal id="cash" title="الصندوق والفواتير" sheet={false} onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'الصندوق والفواتير' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.mouseDown(dialog.parentElement!); // the overlay itself
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('on a phone: from below, the full width', () => {
    render(<HelpClipModal id="cash" title="الصندوق والفواتير" sheet onClose={() => {}} />);
    expect(screen.getByRole('dialog').querySelector('[data-sheet]')?.getAttribute('data-sheet')).toBe('true');
  });
});
