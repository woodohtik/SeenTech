import { describe, expect, it } from 'vitest';
import { freeArea, placeCard } from './guidePlacement';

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

// Golden 39 (23 December): the card went under the sidebar on a computer and under the tab bar on a phone (both
// z 40, the card 38), and «تخطي الدليل» could not be pressed. The card stays in the space they leave.
describe('the card stays clear of the sidebar and the phone\'s bars', () => {
  const desktop = { width: 1366, height: 768 };
  const phone = { width: 390, height: 844 };
  const sidebarRight = { top: 0, left: 1106, width: 260, height: 768 };

  it('freeArea: a sidebar on the right (Arabic) or the left takes its side; a bar at the top or the bottom its edge', () => {
    expect(freeArea(desktop, [sidebarRight])).toEqual({ top: 0, left: 0, width: 1106, height: 768 });
    expect(freeArea(desktop, [{ top: 0, left: 0, width: 260, height: 768 }])).toEqual({ top: 0, left: 260, width: 1106, height: 768 });
    expect(freeArea(phone, [{ top: 0, left: 0, width: 390, height: 56 }, { top: 780, left: 0, width: 390, height: 64 }])).toEqual({ top: 56, left: 0, width: 390, height: 724 });
    expect(freeArea(phone, [])).toEqual({ top: 0, left: 0, width: 390, height: 844 });
  });

  it('a computer, the place in the sidebar («طلب جديد»): the card beside it, out of the sidebar', () => {
    const area = freeArea(desktop, [sidebarRight]);
    const spot = placeCard({ top: 80, left: 1130, width: 210, height: 44 }, card, desktop, 0, area);
    expect(spot.left + spot.width).toBeLessThanOrEqual(1106 - 12);
    expect(spot.top).toBe(136);
  });

  it('a phone: docked over the tab bar, not under it; at the top, under the top bar', () => {
    const area = freeArea(phone, [{ top: 0, left: 0, width: 390, height: 56 }, { top: 780, left: 0, width: 390, height: 64 }]);
    const bottom = placeCard({ top: 300, left: 20, width: 350, height: 44 }, card, phone, 0, area);
    expect(bottom.top + card.height).toBeLessThanOrEqual(780 - 12);
    const top = placeCard({ top: 640, left: 20, width: 350, height: 44 }, card, phone, 0, area);
    expect(top.top).toBe(56 + 12);
  });
});
