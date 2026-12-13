import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Scissors, Spool, Flower2, Package, CheckCircle2, Truck } from 'lucide-react';
import { STAGE_ICONS } from './stageIcons';
import { STATUS_CONFIG } from './orderStatusConfig';

// seen-full-live-test-2026-12-13-task.md, ت7: the status menu showed a clock for «خياطة», a ticked box for «تطريز»
// and a box for «كوي وتغليف». One dictionary, by meaning, for the menu and the customer's tracking page.
describe('the stage icons', () => {
  it('each stage has the icon of its meaning', () => {
    expect(STAGE_ICONS).toMatchObject({ cutting: Scissors, sewing: Spool, embroidery: Flower2, ironing_packaging: Package, ready: CheckCircle2, delivered: Truck });
  });
  it('the status menu reads them from the dictionary', () => {
    for (const k of ['cutting', 'sewing', 'embroidery', 'ironing_packaging', 'ready', 'delivered'] as const) {
      expect(STATUS_CONFIG[k].icon).toBe(STAGE_ICONS[k]);
    }
  });
  it("the customer's tracking page takes the same ones", () => {
    const src = readFileSync('src/components/public/OrderTracking.tsx', 'utf8');
    expect(src).toContain("Icon: STAGE_ICONS.cutting");
    expect(src).toContain("Icon: STAGE_ICONS.sewing");
    expect(src).toContain("Icon: STAGE_ICONS.ironing_packaging");
  });
});
