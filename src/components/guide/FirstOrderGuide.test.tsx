// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'n' in o ? `${k}:${o.n}/${o.total}` : k), i18n: { language: 'ar' } }) }));
// The shop: how many orders, and whether «أول طلب» was already claimed.
const shop = { orders: 0, claimed: false };
const asked: string[] = [];
vi.mock('../../lib/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      asked.push(table);
      const chain: any = { select: () => chain, eq: () => chain, limit: () => chain,
        then: (ok: (v: unknown) => unknown) => Promise.resolve(table === 'orders'
          ? { count: shop.orders, error: null }
          : { data: shop.claimed ? [{ key: 'first_order' }] : [], error: null }).then(ok) };
      return chain;
    },
  },
}));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ capabilities: { body_measurements: 'thobe' }, isLegacyVertical: true }) }));
const info = vi.fn();
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ info }) }));

import FirstOrderGuide from './FirstOrderGuide';
import type { GuideForm } from './firstOrderSteps';
import { readGuideState, reportGuideForm, resetGuideForm, restartFirstOrderGuide, writeGuideState } from './guideState';

const blank: GuideForm = {
  customer: false, garment: false, fabric: false, measures: true, measured: false, measuresRequired: false,
  measuresMissing: 0, price: false, date: false, saved: false,
};
const setTab = vi.fn();
const card = () => document.querySelector('[data-first-order-guide]');
const stepShown = () => card()?.getAttribute('data-first-order-guide');

function show(path: string, role = 'owner') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <div data-tool="new_order" /><div data-order-customer="" /><div data-order-money="" />
      <FirstOrderGuide tenantId="t-1" staffId="s-1" role={role} />
    </MemoryRouter>,
  );
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe('FirstOrderGuide (seen-first-order-guide-task.md)', () => {
  beforeEach(() => {
    localStorage.clear(); resetGuideForm(); info.mockReset(); setTab.mockReset(); asked.length = 0;
    shop.orders = 0; shop.claimed = false;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as never;
  });
  afterEach(() => { cleanup(); resetGuideForm(); document.body.removeAttribute('data-guide-running'); });

  it('the owner of a shop with no order, on «الوصول السريع»: step 1 of 8 on «طلب جديد»', async () => {
    show('/start');
    await settle();
    expect(stepShown()).toBe('new_order');
    expect(card()?.textContent).toContain('guide.first_order.step_of:1/8');
    expect(card()?.textContent).toContain('guide.first_order.steps.new_order.title');
    expect(screen.queryByRole('button', { name: 'guide.first_order.next' }), '«التالي» only on optional steps').toBeNull();
    expect(readGuideState('t-1', 's-1')).toMatchObject({ status: 'running' });
    expect(document.body.hasAttribute('data-guide-running'), 'help clips stay away (isTourRunning)').toBe(true);
  });

  it('a manager too; a tailor or cashier never by itself', async () => {
    show('/start', 'manager');
    await settle();
    expect(stepShown()).toBe('new_order');
    cleanup(); asked.length = 0;
    show('/start', 'tailor');
    await settle();
    expect(card()).toBeNull();
    expect(asked, 'not even a question to the server').toEqual([]);
  });

  it('a shop with orders, or whose first order was claimed (a seeded shop): nothing, and not asked again', async () => {
    shop.orders = 3;
    show('/start');
    await settle();
    expect(card()).toBeNull();
    expect(readGuideState('t-1', 's-1')?.status).toBe('done');
    cleanup(); localStorage.clear(); shop.orders = 0; shop.claimed = true;
    show('/start');
    await settle();
    expect(card()).toBeNull();
  });

  it('only on «الوصول السريع» and the new order', async () => {
    show('/customers');
    await settle();
    expect(card()).toBeNull();
  });

  it('on the order: the first step not done, and on as each is done', async () => {
    show('/orders/new');
    act(() => reportGuideForm(blank, setTab));
    await settle();
    expect(stepShown()).toBe('customer');
    expect(card()?.textContent).toContain('guide.first_order.step_of:2/8');
    act(() => reportGuideForm({ ...blank, customer: true }, setTab));
    expect(stepShown()).toBe('piece');
    act(() => reportGuideForm({ ...blank, customer: true, garment: true, fabric: true }, setTab));
    expect(stepShown()).toBe('measure');
    // Measurements not required: «التالي».
    fireEvent.click(screen.getByRole('button', { name: 'guide.first_order.next' }));
    expect(stepShown()).toBe('price');
    act(() => reportGuideForm({ ...blank, customer: true, garment: true, fabric: true, price: true, date: true }, setTab));
    expect(stepShown()).toBe('money');
    fireEvent.click(screen.getByRole('button', { name: 'guide.first_order.next' }));
    expect(stepShown()).toBe('save');
    expect(screen.queryByRole('button', { name: 'guide.first_order.next' })).toBeNull();
  });

  it('a phone: the step\'s own tab is opened', async () => {
    show('/orders/new');
    act(() => reportGuideForm({ ...blank, customer: true, garment: true, fabric: true, measured: true, price: true }, setTab));
    await settle();
    expect(stepShown()).toBe('when');
    expect(setTab).toHaveBeenCalledWith('pay');
  });

  it('saved: done, the card gone; «مبروك» is the celebrations\' own', async () => {
    show('/orders/new');
    act(() => reportGuideForm(blank, setTab));
    await settle();
    act(() => { reportGuideForm({ ...blank, saved: true }, setTab); reportGuideForm(null, null); });
    await settle();
    expect(card()).toBeNull();
    expect(readGuideState('t-1', 's-1')?.status).toBe('done');
  });

  it('«تخطي الدليل»: closed with no question, the note, and not by itself again', async () => {
    show('/start');
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'guide.first_order.skip' }));
    expect(card()).toBeNull();
    expect(info).toHaveBeenCalledWith('guide.first_order.skipped');
    expect(readGuideState('t-1', 's-1')?.status).toBe('skipped');
    cleanup();
    show('/start');
    await settle();
    expect(card()).toBeNull();
  });

  it('left half way and back: on from the same step', async () => {
    writeGuideState('t-1', 's-1', { step: 7, status: 'running' });
    show('/orders/new');
    act(() => reportGuideForm({ ...blank, customer: true, garment: true, fabric: true, price: true, date: true }, setTab));
    await settle();
    expect(stepShown(), 'the measurements and the payment were passed before').toBe('save');
  });

  it('«دليل أول طلب» from the help menu: from step 1, even in a shop with orders, even after a skip', async () => {
    shop.orders = 5;
    writeGuideState('t-1', 's-1', { step: 4, status: 'skipped' });
    show('/start');
    await settle();
    expect(card()).toBeNull();
    act(() => restartFirstOrderGuide('t-1', 's-1'));
    await waitFor(() => expect(stepShown()).toBe('new_order'));
  });
});
