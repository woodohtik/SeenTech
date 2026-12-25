// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../../i18n/locales/ar.json';
import { ToolMessage } from './ToolMessage';

// seen-salem-chat-round2-task.md, item 10: the data inside Salem's bubble at the message's own size -- no
// frame, no title, no icon, no coloured chips; a long list shows 5, then «و8 غيرها» and «اعرض الباقي».
beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
afterEach(cleanup);

const orders = Array.from({ length: 13 }, (_, i) => ({ customer_name: `عميل ${i + 1}`, order_number: 100 + i, status: 'sewing' }));

describe('ToolMessage', () => {
  it('lines, the name bold; no section, h4, border or chip', () => {
    const { container } = render(<ToolMessage name="getPendingOrders" result={{ orders: orders.slice(0, 2) }} />);
    expect(screen.getByText('عميل 1').tagName).toBe('STRONG');
    expect(container.querySelector('section, h4, [class*="border"], [class*="rounded-full"]')).toBeNull();
  });

  it('13 orders: the first 5, «و8 غيرها», and «اعرض الباقي» opens the rest in place', () => {
    render(<ToolMessage name="getPendingOrders" result={{ orders }} />);
    expect(screen.getByText('عميل 5')).toBeTruthy();
    expect(screen.queryByText('عميل 6')).toBeNull();
    expect(screen.getByText('و8 غيرها')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'اعرض الباقي' }));
    expect(screen.getByText('عميل 13')).toBeTruthy();
    expect(screen.queryByText('و8 غيرها')).toBeNull();
  });

  it('an amount and its riyal sign stay together', () => {
    const { container } = render(<ToolMessage name="getSalesSummary" result={{ totalSales: 2340, totalRevenueCollected: 1900 }} />);
    const amount = [...container.querySelectorAll('[data-amount]')].map((e) => e as HTMLElement);
    expect(amount).toHaveLength(2);
    expect(amount[0].className).toContain('whitespace-nowrap');
    expect(amount[0].textContent).toContain('2,340');
  });
});
