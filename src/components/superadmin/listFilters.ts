/**
 * «إدارة المشتركين»'s search and filters, kept in the link (seen-admin-tenant-page-task.md):
 * ?q=&status=&vertical=, plus test=1 (show test shops) and unpaid=1. Only what differs from the
 * start is written, so the plain list stays /admin/tailors.
 */
export interface ListFilters {
  search: string;
  status: string;
  vertical: string;
  hideTest: boolean;
  unpaidOnly: boolean;
}

export function filtersFromParams(p: URLSearchParams): ListFilters {
  return {
    search: p.get('q') ?? '',
    status: p.get('status') || 'all',
    vertical: p.get('vertical') || 'all',
    hideTest: p.get('test') !== '1',
    unpaidOnly: p.get('unpaid') === '1',
  };
}

export function filtersToParams(f: ListFilters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.search) p.set('q', f.search);
  if (f.status !== 'all') p.set('status', f.status);
  if (f.vertical !== 'all') p.set('vertical', f.vertical);
  if (!f.hideTest) p.set('test', '1');
  if (f.unpaidOnly) p.set('unpaid', '1');
  return p;
}
