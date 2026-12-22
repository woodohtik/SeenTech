import { describe, expect, it } from 'vitest';
import { placeCard } from './guidePlacement';

// seen-first-order-guide-task.md, question 3: the card beside the place (computer), at the bottom at the
// screen's width (phone), and never under the «مبروك» card.
const card = { width: 360, height: 150 };

describe('placeCard', () => {
  it('a computer: under the place when there is room, centred on it', () => {
    expect(placeCard({ top: 100, left: 500, width: 200, height: 48 }, card, { width: 1366, height: 768 })).toEqual({ top: 160, left: 420, width: 360 });
  });

  it('a computer, the place low on the screen (the save): over it', () => {
    expect(placeCard({ top: 700, left: 1000, width: 300, height: 48 }, card, { width: 1366, height: 768 })).toEqual({ top: 538, left: 970, width: 360 });
  });

  it('a computer: under the «مبروك» card when it is showing', () => {
    expect(placeCard({ top: 20, left: 500, width: 200, height: 40 }, card, { width: 1366, height: 768 }, 180).top).toBe(192);
  });

  it('a phone: at the bottom, the screen\'s width less its margins', () => {
    expect(placeCard({ top: 120, left: 12, width: 366, height: 48 }, card, { width: 390, height: 844 })).toEqual({ top: 682, left: 12, width: 366 });
  });

  it('a phone, the place at the bottom (the save bar): the card at the top, under «مبروك» if it shows', () => {
    const save = { top: 780, left: 200, width: 170, height: 48 };
    expect(placeCard(save, card, { width: 390, height: 844 })).toEqual({ top: 12, left: 12, width: 366 });
    expect(placeCard(save, card, { width: 390, height: 844 }, 140).top).toBe(152);
  });
});
