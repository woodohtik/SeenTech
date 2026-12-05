// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import ReportsVatTab from './ReportsVatTab';

afterEach(cleanup);

const t = ((k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k)) as never;
const vatStats = { outputVat: 150, inputVat: 30, netVatDue: 120 } as never;

// seen-reports-by-role-study.md, ف13: the tax tab says when the next return is due.
describe('ReportsVatTab', () => {
  it('the next return: its quarter, its last day and the days left', () => {
    render(<ReportsVatTab t={t} vatStats={vatStats} today={new Date(2026, 11, 5)} />);
    const note = screen.getByTestId('vat-return-due');
    expect(note.textContent).toContain('reports.vat_return_next');
    expect(note.textContent).toContain('"quarter":4');
    expect(note.textContent).toContain('"year":2026');
    expect(note.textContent).toContain('"count":57');
    expect(note.textContent).toContain('reports.vat_return_basis');
  });
});
