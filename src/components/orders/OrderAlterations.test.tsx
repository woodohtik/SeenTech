// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, test, vi } from 'vitest';

// seen-reports-by-role-study.md, phase 4 (question 5): «رجع للتعديل».
let rows: unknown[] = [];
const rpc = vi.fn(async () => ({ data: 'new-id', error: null }));
function chain(result: unknown): any {
  const b: any = new Proxy({}, {
    get(_t, m: string) {
      if (m === 'then') return (ok: (v: unknown) => void) => ok({ data: result, error: null });
      if (m === 'maybeSingle') return () => Promise.resolve({ data: null, error: null });
      return () => b;
    },
  });
  return b;
}
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: (t: string) => chain(t === 'order_alterations' ? rows : []), rpc: (...a: unknown[]) => rpc(...(a as [])) } }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), handleError: vi.fn() }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { OrderAlterations } from './OrderAlterations';
afterEach(() => { cleanup(); rpc.mockClear(); });
const view = (props: Partial<React.ComponentProps<typeof OrderAlterations>> & { status: string }) =>
  render(<QueryClientProvider client={new QueryClient()}>
    <OrderAlterations order={{ id: 'O1', status: props.status }} canRecord={props.canRecord ?? false} canFinishAll={props.canFinishAll ?? false} staffId={props.staffId} />
  </QueryClientProvider>);

test('an order not delivered, with no alteration, shows nothing', () => {
  rows = [];
  const { container } = view({ status: 'sewing', canRecord: true });
  expect(container.textContent).toBe('');
});

test('the counter records a delivered order brought back, with its reason', async () => {
  rows = [];
  view({ status: 'delivered', canRecord: true, canFinishAll: true });
  fireEvent.click(await screen.findByTestId('record-alteration'));
  fireEvent.change(screen.getByLabelText('orders.alterations.reason'), { target: { value: 'الكم طويل' } });
  fireEvent.click(screen.getByRole('button', { name: 'orders.alterations.save' }));
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('record_order_alteration', { p_order_id: 'O1', p_reason: 'الكم طويل' }));
});

test('the tailor closes their own alteration, not another tailor\'s; no record button for them', async () => {
  rows = [
    { id: 'a1', reason: 'الكم طويل', created_by_name: 'الكاشير', created_at: '2026-12-06T10:00:00Z', done_at: null, tailor_id: 'T1' },
    { id: 'a2', reason: 'الياقة', created_by_name: 'الكاشير', created_at: '2026-12-05T10:00:00Z', done_at: null, tailor_id: 'T2' },
  ];
  view({ status: 'delivered', canRecord: false, staffId: 'T1' });
  const finish = await screen.findAllByRole('button', { name: 'orders.alterations.finish' });
  expect(finish).toHaveLength(1);
  expect(screen.queryByTestId('record-alteration')).toBeNull();
  fireEvent.click(finish[0]);
  await waitFor(() => expect(rpc).toHaveBeenCalledWith('finish_order_alteration', { p_id: 'a1' }));
});
