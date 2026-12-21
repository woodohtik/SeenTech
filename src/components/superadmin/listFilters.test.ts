import { describe, expect, it } from 'vitest';
import { filtersFromParams, filtersToParams } from './listFilters';

// seen-admin-tenant-page-task.md: the list's search and filters live in the link, so coming back
// from a shop's page finds the list as it was left.
describe('the shop list\'s filters in the link', () => {
  it('nothing in the link: everything, test shops hidden', () => {
    expect(filtersFromParams(new URLSearchParams(''))).toEqual({ search: '', status: 'all', vertical: 'all', hideTest: true, unpaidOnly: false });
  });

  it('reads q, status, vertical, test and unpaid', () => {
    expect(filtersFromParams(new URLSearchParams('q=خياط&status=inactive&vertical=abayas&test=1&unpaid=1')))
      .toEqual({ search: 'خياط', status: 'inactive', vertical: 'abayas', hideTest: false, unpaidOnly: true });
  });

  it('writes only what differs from the start, and reads back the same', () => {
    const f = { search: 'الرياض', status: 'active', vertical: 'all', hideTest: true, unpaidOnly: false };
    const p = filtersToParams(f);
    expect(p.toString()).toBe(new URLSearchParams({ q: 'الرياض', status: 'active' }).toString());
    expect(filtersFromParams(p)).toEqual(f);
    expect(filtersToParams(filtersFromParams(new URLSearchParams(''))).toString()).toBe('');
  });
});
