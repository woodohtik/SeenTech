// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { saveLastKnown, lastKnownInitial } from './lastKnownCache';

// seen-live-audit-round3-2026-12-03-task.md (found while checking M1 live):
// the suppliers page opened with yesterday's purchase orders, including two
// that had been deleted, because the copy kept in the browser was handed to
// react-query as fresh data and the 30s staleTime held off the real fetch.
// The copy now carries the time it was saved, so an old copy is shown at once
// and then replaced by the database's.
describe('the last-known copy', () => {
  it('an old copy is shown, then fetched again straight away', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T10:00:00Z'));
    saveLastKnown('t1', 'purchase_orders', ['PO-0001 (deleted since)']);
    vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
    vi.useRealTimers();
    const queryFn = vi.fn().mockResolvedValue([]);
    const qc = new QueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useQuery({ queryKey: ['po'], queryFn, staleTime: 30_000, ...lastKnownInitial<string[]>('t1', 'purchase_orders') }), { wrapper });
    expect(result.current.data).toEqual(['PO-0001 (deleted since)']);
    await waitFor(() => expect(queryFn).toHaveBeenCalled());
    await waitFor(() => expect(result.current.data).toEqual([]));
  });

  it('no screen hands the copy over without its time', () => {
    for (const f of ['src/components/Suppliers.tsx', 'src/components/Reports.tsx', 'src/components/Settings.tsx']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/initialData: \(\) => tenantId \? getLastKnown/);
    }
  });
});
