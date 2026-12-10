// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resolveMeasurementTemplate } from '../../constants/measurementTemplate';
import { resolveStyleOptions } from '../../constants/styleOptions';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
const toastError = vi.fn();
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: toastError, success: vi.fn() }) }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ tenantId: 't1', capabilities: { body_measurements: 'thobe' } }) }));
vi.mock('../../hooks/useMeasurementTemplate', () => ({
  useMeasurementTemplate: () => ({ template: resolveMeasurementTemplate([], 'thobe'), settings: { sheetLanguage: 'en' } }),
}));
vi.mock('../../hooks/useStyleOptions', () => ({ useStyleOptions: () => ({ groups: resolveStyleOptions([]) }) }));
const exportMeasurementSheet = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock('../printing/measurementSheetExport', () => ({ exportMeasurementSheet: (...args: unknown[]) => exportMeasurementSheet(...args) }));

import OrderSheetButton from './OrderSheetButton';
import type { Order } from '../../types';

// seen-order-sheet-untaxed-invoice-task.md, question 6: a ruler on each row
// of the orders list; a small menu «طباعة» and «PDF» that makes the same
// sheet as the order's details; dimmed when the order has no measurements.
const order = { id: 'o1', orderNumber: '166', customerName: 'حسام', items: [] } as unknown as Order;
const pieces = [{ values: { length: 140 }, name: 'ثوب', extras: [] }];
beforeEach(() => { exportMeasurementSheet.mockClear(); toastError.mockClear(); });
afterEach(cleanup);

describe('OrderSheetButton', () => {
  it('a ruler named «ورقة المقاسات»; pressing it opens «طباعة» and «PDF»', () => {
    render(<OrderSheetButton order={order} pieces={pieces} unit="cm" />);
    const button = screen.getByRole('button', { name: 'measurement_sheet.button' });
    expect(button.getAttribute('title')).toBe('measurement_sheet.button');
    expect(button.querySelector('svg.lucide-ruler')).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['measurement_sheet.print', 'measurement_sheet.pdf']);
  });

  it('PDF: the order\'s pieces, its number and customer, through the same export as the details', async () => {
    render(<OrderSheetButton order={order} pieces={pieces} unit="cm" />);
    fireEvent.click(screen.getByRole('button', { name: 'measurement_sheet.button' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'measurement_sheet.pdf' }));
    await waitFor(() => expect(exportMeasurementSheet).toHaveBeenCalledTimes(1));
    expect(exportMeasurementSheet.mock.calls[0][0]).toMatchObject({
      mode: 'pdf', kind: 'filled', set: 'thobe', pieces, customerName: 'حسام', orderNumber: '166', unit: 'cm', secondLang: 'en', tenantId: 't1',
    });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('print', async () => {
    render(<OrderSheetButton order={order} pieces={pieces} unit="inch" />);
    fireEvent.click(screen.getByRole('button', { name: 'measurement_sheet.button' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'measurement_sheet.print' }));
    await waitFor(() => expect(exportMeasurementSheet).toHaveBeenCalledTimes(1));
    expect(exportMeasurementSheet.mock.calls[0][0]).toMatchObject({ mode: 'print', unit: 'inch' });
  });

  it('pressing it does not open the order (the row behind it)', () => {
    const onRow = vi.fn();
    render(<div onClick={onRow}><OrderSheetButton order={order} pieces={pieces} unit="cm" /></div>);
    fireEvent.click(screen.getByRole('button', { name: 'measurement_sheet.button' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'measurement_sheet.print' }));
    expect(onRow).not.toHaveBeenCalled();
  });

  it('an order with no measurements: dimmed, says why, does nothing', () => {
    render(<OrderSheetButton order={order} pieces={[]} unit="cm" />);
    const button = screen.getByRole('button', { name: 'measurement_sheet.no_measurements' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('title')).toBe('measurement_sheet.no_measurements');
    fireEvent.click(button);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(exportMeasurementSheet).not.toHaveBeenCalled();
  });

  it('a failure says so', async () => {
    exportMeasurementSheet.mockRejectedValueOnce(new Error('boom'));
    render(<OrderSheetButton order={order} pieces={pieces} unit="cm" />);
    fireEvent.click(screen.getByRole('button', { name: 'measurement_sheet.button' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'measurement_sheet.pdf' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('measurement_sheet.failed'));
  });

  it('closes with a press anywhere outside it or with Escape, with no layer over the page; a scroll moves it with the ruler', () => {
    render(<div><p data-testid="elsewhere">x</p><OrderSheetButton order={order} pieces={pieces} unit="cm" /></div>);
    const button = screen.getByRole('button', { name: 'measurement_sheet.button' });
    fireEvent.click(button);
    expect(document.querySelector('.fixed.inset-0')).toBeNull();
    fireEvent.pointerDown(screen.getByRole('menuitem', { name: 'measurement_sheet.pdf' }));
    expect(screen.getByRole('menu')).toBeTruthy(); // a press inside stays open
    fireEvent.pointerDown(screen.getByTestId('elsewhere'));
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(button);
    // The scroll that brings the ruler into view can come just after the press: the menu stays, at the ruler.
    fireEvent.scroll(window);
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });
});
