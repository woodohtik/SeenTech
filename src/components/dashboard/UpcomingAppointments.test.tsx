// @vitest-environment jsdom
/**
 * seen-live-audit-round5-2026-12-03-task.md, M3 (founder question 3): the
 * dashboard's «مواعيد القياس: X مواعيد اليوم» counted orders at the measuring
 * stage, and a booked visit showed nowhere. It counts today's booked
 * appointments now, and opens the coming ones.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const rows = [
  { id: 'a1', kind: 'measurement_visit', starts_at: '2026-12-05T15:00:00Z', status: 'scheduled', customers: { name: 'عميل الزيارة' } },
  { id: 'a2', kind: 'fitting', starts_at: '2026-12-06T10:00:00Z', status: 'scheduled', customers: null },
];
const calls: unknown[][] = [];
const chain: Record<string, unknown> = {};
for (const k of ['select', 'eq', 'gte', 'lt', 'neq']) chain[k] = (...a: unknown[]) => { calls.push([k, ...a]); return chain; };
chain.order = async () => ({ data: rows, error: null });
chain.then = (res: (v: unknown) => void) => res({ count: 2, error: null });
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => chain } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));

import { appointmentDayRange, UpcomingAppointments } from './UpcomingAppointments';

afterEach(() => { cleanup(); calls.length = 0; });

describe('today\'s appointments', () => {
  it('today runs from local midnight to the next', () => {
    const { from, to } = appointmentDayRange(new Date(2026, 11, 5, 15, 30));
    expect(new Date(from).getHours()).toBe(0);
    expect(new Date(to).getTime() - new Date(from).getTime()).toBe(24 * 3600 * 1000);
  });

  it('the list shows each coming appointment with its customer and kind', async () => {
    render(<UpcomingAppointments tenantId="t1" onClose={() => {}} />);
    expect(await screen.findByText('عميل الزيارة')).toBeTruthy();
    expect(screen.getByText('appointments.kind.measurement_visit')).toBeTruthy();
    expect(screen.getByText('appointments.kind.fitting')).toBeTruthy();
  });
});
