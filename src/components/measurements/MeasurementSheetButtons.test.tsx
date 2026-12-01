// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { resolveMeasurementTemplate } from '../../constants/measurementTemplate';
import { resolveStyleOptions } from '../../constants/styleOptions';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
const toastError = vi.fn();
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ error: toastError, success: vi.fn() }) }));
let body: string | null = 'thobe';
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ tenantId: 't1', capabilities: { body_measurements: body } }) }));
vi.mock('../../hooks/useMeasurementTemplate', () => ({
  useMeasurementTemplate: () => ({ template: resolveMeasurementTemplate([], 'thobe'), settings: { sheetLanguage: 'ur' } }),
}));
vi.mock('../../hooks/useStyleOptions', () => ({ useStyleOptions: () => ({ groups: resolveStyleOptions([]) }) }));
const exportMeasurementSheet = vi.fn(async (..._args: unknown[]) => undefined);
vi.mock('../printing/measurementSheetExport', () => ({ exportMeasurementSheet: (...args: unknown[]) => exportMeasurementSheet(...args) }));

import MeasurementSheetButtons from './MeasurementSheetButtons';

// seen-measurement-templates-task.md, phase 6: «ورقة المقاسات» -- PDF and print,
// blank or filled, in the shop's second sheet language.
beforeEach(() => { exportMeasurementSheet.mockClear(); toastError.mockClear(); body = 'thobe'; });
afterEach(cleanup);

describe('MeasurementSheetButtons', () => {
  it('filled: downloads the customer\'s sheet as a PDF', async () => {
    render(<MeasurementSheetButtons kind="filled" values={{ length: 140 }} customerName="أحمد" orderNumber={7} unit="cm" />);
    fireEvent.click(screen.getByRole('button', { name: /measurement_sheet.download/ }));
    await waitFor(() => expect(exportMeasurementSheet).toHaveBeenCalledTimes(1));
    expect(exportMeasurementSheet.mock.calls[0][0]).toMatchObject({
      mode: 'pdf', kind: 'filled', set: 'thobe', values: { length: 140 }, customerName: 'أحمد', orderNumber: 7, unit: 'cm', secondLang: 'ur', tenantId: 't1',
    });
  });
  it('blank: prints the blank sheet', async () => {
    render(<MeasurementSheetButtons kind="blank" unit="inch" />);
    fireEvent.click(screen.getByRole('button', { name: /measurement_sheet.print/ }));
    await waitFor(() => expect(exportMeasurementSheet).toHaveBeenCalledTimes(1));
    expect(exportMeasurementSheet.mock.calls[0][0]).toMatchObject({ mode: 'print', kind: 'blank' });
  });
  it('a failure says so', async () => {
    exportMeasurementSheet.mockRejectedValueOnce(new Error('boom'));
    render(<MeasurementSheetButtons kind="blank" unit="cm" />);
    fireEvent.click(screen.getByRole('button', { name: /measurement_sheet.download/ }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('measurement_sheet.failed'));
  });
  it('an activity without body measurements has no sheet', () => {
    body = null;
    const { container } = render(<MeasurementSheetButtons kind="blank" unit="cm" />);
    expect(container.firstChild).toBeNull();
  });
});
