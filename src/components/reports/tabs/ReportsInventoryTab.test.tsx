// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InventoryItem } from '../../../types';

// The staging trial of seen-readings-design-task.md (13 Dec): the low stock
// said «0 meter» and «الحد الأدنى: 10 meter» -- the unit is a key, not a word.
vi.mock('recharts', () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { BarChart: Box, Bar: Box, XAxis: Box, YAxis: Box, CartesianGrid: Box, Tooltip: Box, ResponsiveContainer: Box };
});
import ReportsInventoryTab from './ReportsInventoryTab';

afterEach(cleanup);

const words: Record<string, string> = { 'inventory.units.meter': 'متر', 'inventory.units.roll': 'رول' };
const t = ((k: string, o?: Record<string, unknown>) => {
  if (typeof o === 'string') return words[k] ?? o;
  if (k === 'reports.min_threshold_value') return `الحد الأدنى: ${o?.value} ${o?.unit}`;
  return words[k] ?? k;
}) as never;

const item = (id: string, unit: string, quantity: number) =>
  ({ id, name: `item ${id}`, unit, quantity, minThreshold: 10 }) as unknown as InventoryItem;

describe('«تنبيهات المخزون المنخفض»', () => {
  it("names the unit in the shop's language", () => {
    render(<ReportsInventoryTab t={t} inventoryStats={{ lowStockItems: [item('a', 'meter', 0), item('b', 'roll', 2)], topItems: [] }} />);
    expect(screen.getByText('0 متر')).toBeTruthy();
    expect(screen.getByText('2 رول')).toBeTruthy();
    expect(screen.getByText('الحد الأدنى: 10 متر')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\bmeter\b|\broll\b/);
  });

  it('keeps a unit it has no word for as it is', () => {
    render(<ReportsInventoryTab t={t} inventoryStats={{ lowStockItems: [item('c', 'كرتون', 1)], topItems: [] }} />);
    expect(screen.getByText('1 كرتون')).toBeTruthy();
  });
});
