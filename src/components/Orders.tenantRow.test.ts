import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// seen-full-live-test-2026-12-13-task.md, س2: «الطلبات» read the shop's row itself on every open, beside the
// app's one shared read of it (lib/tenantRow.ts, 10 seconds) -- tenants five times in one open.
test('«الطلبات» reads the shop through the shared read', () => {
  const src = readFileSync('src/components/Orders.tsx', 'utf8');
  expect(src).not.toContain("from('tenants').select('*')");
  expect(src).toContain('readTenantRow(tenantId)');
});
