import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round2-2026-12-02-task.md, T9: the assistant's button sat on the
// inventory's actions column and the point of sale's last products: at large
// widths nothing left room for it under the last row. The layout guard measures
// it (under-assistant); this keeps the room in place.
describe("room under the last row for the assistant's button", () => {
  it('every page but the sales page, whose panels scroll on their own', () => {
    const layout = readFileSync('src/components/Layout.tsx', 'utf8');
    expect(layout).toContain("location.pathname.startsWith('/sales') ? 'lg:pb-8' : 'lg:pb-24'");
    // «main-640:p-8» set all four sides and won over every bottom rule: 32px at
    // 820 and at 1699 alike (measured on staging). Sides and top only.
    const main = layout.slice(layout.indexOf('<main'), layout.indexOf('>', layout.indexOf('data-tour="dashboard-container"')));
    expect(main).not.toContain('main-640:p-8 ');
    expect(main).toContain('main-640:px-8 main-640:pt-8');
  });
  it("the point of sale's product grid", () => {
    expect(readFileSync('src/components/POS.tsx', 'utf8')).toMatch(/p-4 main-640:p-6 pb-24 main-640:pb-24 overflow-y-auto/);
  });
  it('the layout guard checks it, with a stand-in where the assistant is off', () => {
    const guard = readFileSync('e2e/golden/zz-layout-guard.spec.ts', 'utf8');
    expect(guard).toContain("check: 'under-assistant'");
    // The stand-in is the launcher's size: Salem's face, a 64px circle (seen-salem-face-button-task.md); the page
    // keeps 96px under it from 1024px (lg:pb-24 above), more than its 24px from the edge and its 64.
    expect(guard).toContain("standIn.style.cssText = 'width:64px;height:64px'");
    expect(readFileSync('src/components/SeenAIFab.tsx', 'utf8')).toContain('block size-16 !rounded-full border-[3px] border-white');
  });
});
