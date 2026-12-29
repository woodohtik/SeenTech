import type { Popover } from 'driver.js';

/**
 * The card of the one-step tour Salem opens. driver.js's highlight() gives a card `showButtons: []` unless
 * the card says otherwise, ignoring the driver's own setting, so the × is asked for here.
 */
export function miniTourPopover(p: Pick<Popover, 'title' | 'description' | 'side' | 'align'>): Popover {
  return { ...p, showButtons: ['close'] };
}
