// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { driver } from 'driver.js';
import { miniTourPopover } from './miniTourPopover';

// Salem's «ايه» opens a one-step tour with driver.js's highlight(). highlight() gives the card
// `showButtons: []` unless the card itself says otherwise, so the driver's own setting never showed the ×
// (golden 41: the card stayed, and there was nothing to close it with).
describe('the card of Salem\'s one-step tour', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('shows its ×, and the × closes it', () => {
    document.body.innerHTML = '<button id="add">إضافة عميل جديد</button>';
    const onCloseClick = vi.fn();
    const d = driver({ animate: false, showButtons: ['close'], onCloseClick });
    d.highlight({ element: '#add', popover: miniTourPopover({ title: 'إضافة عميل جديد', description: 'سجّل العميل', side: 'bottom', align: 'end' }) });

    const close = document.querySelector<HTMLButtonElement>('.driver-popover-close-btn');
    expect(close?.style.display).toBe('block');
    close!.click();
    expect(onCloseClick).toHaveBeenCalledTimes(1);
    d.destroy();
  });
});
