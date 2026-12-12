// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const opened: Array<{ phone?: string | null; message: string; kind: string }> = [];
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'ar', exists: (k: string) => k.endsWith('__technician') } }),
}));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{`SAR ${amount}`}</span> }));
let vertical: { modules: string[]; capabilities: { workshop_term: string; item_term: string } } = { modules: ['orders'], capabilities: { workshop_term: 'tailor', item_term: 'thobe' } };
vi.mock('../../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => vertical }));
vi.mock('../../../services/verticalService', () => ({ isOrdersModuleOn: (m: string[]) => m.includes('orders') }));
vi.mock('../../../utils/whatsapp', () => ({ openWhatsApp: (a: { phone?: string | null; message: string; kind: string }) => { opened.push(a); return true; } }));
import { WeeklySummaryCard } from './WeeklySummaryCard';

afterEach(() => { cleanup(); opened.length = 0; vertical = { modules: ['orders'], capabilities: { workshop_term: 'tailor', item_term: 'thobe' } }; });

const week = {
  from: '2026-11-28', to: '2026-12-04', orders: 12, net: 4600, delivered: 10, onTime: 8, onTimePct: 80, late: 2,
  bestTailor: { name: 'Tailor A', orders: 7 }, cashFlagged: 1, cashShort: -15, cashOver: 5,
};

// seen-reports-by-role-study.md, phase 6b: «ملخص الأسبوع» for the owner.
describe('«ملخص الأسبوع»', () => {
  it("shows the week's readings", () => {
    render(<WeeklySummaryCard week={week} />);
    const card = screen.getByTestId('home-weekly');
    for (const part of ['SAR 4600', '80%', 'Tailor A', 'SAR 15', 'SAR 5']) expect(card.textContent).toContain(part);
  });

  it('«أرسله بالواتساب» opens WhatsApp with the text, to no one chosen in advance', () => {
    render(<WeeklySummaryCard week={week} />);
    fireEvent.click(screen.getByRole('button', { name: /home.weekly.send/ }));
    expect(opened).toHaveLength(1);
    expect(opened[0].kind).toBe('internal');
    expect(opened[0].phone).toBeUndefined();
    expect(opened[0].message).toContain('4,600.00 home.weekly.sar');
    expect(opened[0].message).toContain('Tailor A');
  });

  // Golden verticals red (CI 47651262173): «أفضل خياط» on a furniture and a fabric shop.
  it('a furniture workshop reads «فني», not «خياط»', () => {
    vertical = { modules: ['orders'], capabilities: { workshop_term: 'technician', item_term: 'piece' } };
    render(<WeeklySummaryCard week={week} />);
    expect(screen.getByTestId('home-weekly').textContent).toContain('home.weekly.best_tailor_label__technician');
    fireEvent.click(screen.getByRole('button', { name: /home.weekly.send/ }));
    expect(opened[0].message).toContain('home.weekly.best_tailor__technician');
  });

  it('a shop with no workshop (fabric) has no on time, late nor best tailor', () => {
    vertical = { modules: ['pos'], capabilities: { workshop_term: 'tailor', item_term: 'thobe' } };
    render(<WeeklySummaryCard week={week} />);
    const text = screen.getByTestId('home-weekly').textContent!;
    for (const k of ['best_tailor', 'on_time', 'late']) expect(text).not.toContain(`home.weekly.${k}`);
    expect(text).toContain('SAR 4600');
    fireEvent.click(screen.getByRole('button', { name: /home.weekly.send/ }));
    for (const k of ['best_tailor', 'on_time', 'late', 'no_tailor', 'no_deliveries']) expect(opened[0].message).not.toContain(`home.weekly.${k}`);
  });
});
