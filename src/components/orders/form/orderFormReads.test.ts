import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// seen-order-speed-number-fields-task.md, phase 1 (c): opening «طلب جديد» read every customer of the
// shop with their measurements (395 KB for 1,200 customers) and the shop's row a second time.
const form = readFileSync(resolve(__dirname, '../../TailoringOrderForm.tsx'), 'utf8');
const field = readFileSync(resolve(__dirname, './OrderCustomerField.tsx'), 'utf8');

describe('what opening the order page reads', () => {
  it('no list of all the customers', () => {
    expect(form).not.toMatch(/from\('customers'\)\s*\.select\([^)]*\)\s*\.eq\('tenant_id',\s*tenantId\)\s*,/);
    expect(form).not.toContain('CUSTOMER_COLUMNS');
    expect(form).toContain('useOrderCustomer(');
  });

  it('the shop\'s row from the one kept for the app (readTenantRow)', () => {
    expect(form).not.toContain("from('tenants')");
    expect(form).toContain('readTenantRow(tenantId)');
  });

  it('the field hands over the row it chose, so the card needs no read', () => {
    expect(field).toMatch(/onChange\(option\.id,\s*option\)/);
    expect(field).toMatch(/onChange\(added\.id,\s*\{ id: added\.id/);
    expect(form).toMatch(/const pickCustomer = \(id: string, row\?/);
  });

  it('a customer added, or an order saved: the list kept is forgotten', () => {
    expect(field).toContain('forgetPickList(tenantId)');
    expect(form).toContain('forgetPickList(tenantId)');
  });
});
