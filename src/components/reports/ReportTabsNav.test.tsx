// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { TrendingUp, Scissors } from 'lucide-react';
import { ReportTabsNav } from './ReportTabsNav';

// seen-full-live-test-2026-12-13-task.md, ت10: the report tabs ran past the screen, with a scrollbar, and the last
// one («عمولات الخياطين») was cut. They now wrap onto a second line: no sideways scrolling, nothing cut.
afterEach(cleanup);
const tabs = [
  { id: 'general', label: 'عام', icon: TrendingUp },
  { id: 'tailor_commissions', label: 'عمولات الخياطين', icon: Scissors },
];

it('the tabs wrap, and nothing scrolls sideways', () => {
  const { container } = render(<ReportTabsNav tabs={tabs} active="general" onSelect={() => {}} />);
  const nav = container.querySelector('#reports-tabs-nav-container')!;
  expect(nav).toBeTruthy();
  expect(nav.className).not.toMatch(/overflow-x-auto/);
  const row = nav.querySelector('[role="tablist"]')!;
  expect(row.className).toMatch(/\bflex-wrap\b/);
  expect(row.className).not.toMatch(/\bw-max\b/);
});

it('each tab keeps its id, and the chosen one is marked', () => {
  const onSelect = vi.fn();
  render(<ReportTabsNav tabs={tabs} active="general" onSelect={onSelect} />);
  expect(document.querySelector('#tab-btn-general')!.className).toMatch(/bg-brand/);
  fireEvent.click(screen.getByText('عمولات الخياطين'));
  expect(onSelect).toHaveBeenCalledWith('tailor_commissions');
});

it('«التقارير» draws its tabs with it', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync('src/components/Reports.tsx', 'utf8');
  expect(src).toContain('<ReportTabsNav');
  expect(src).not.toContain('id="reports-tabs-nav-container"');
});
