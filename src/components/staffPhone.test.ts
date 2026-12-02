import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-live-audit-round2-2026-12-02-task.md, T1: «966551201207+» on the staff
// page -- a class named "ltr" that the stylesheet does not define.
describe('a phone in the staff list and the branches list', () => {
  it('is isolated left to right, not given an undefined class', () => {
    for (const f of ['src/components/Staff.tsx', 'src/components/Inventory/WarehouseManagement.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/className="ltr[ "]/);
      expect(src, f).toMatch(/<bdi dir="ltr"[^>]*>\{(member|branch)\.phone\}<\/bdi>/);
    }
  });
});
