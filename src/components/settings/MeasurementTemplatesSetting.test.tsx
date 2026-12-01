// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { resolveMeasurementTemplate } from '../../constants/measurementTemplate';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}|${Object.entries(o).map(([a, b]) => `${a}=${b}`).join(',')}` : k),
    i18n: { language: 'ar' },
  }),
}));
vi.mock('../../contexts/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), handleError: vi.fn() }) }));
vi.mock('../../contexts/ConfirmContext', () => ({ useConfirm: () => ({ confirm: vi.fn(async () => true) }) }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: { from: () => ({}) } }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ capabilities: { body_measurements: 'thobe' } }) }));
vi.mock('../../hooks/useMeasurementUnit', () => ({ useMeasurementUnit: () => 'cm' }));
vi.mock('../../hooks/useMeasurementTemplate', async () => ({
  measurementTemplateQueryKey: () => ['x'],
  useMeasurementTemplate: () => ({
    template: resolveMeasurementTemplate([], 'thobe'), loading: false,
    settings: { defaultView: 'data_drawing', enabledViews: ['data', 'figure', 'data_drawing'], sheetLanguage: 'en' },
  }),
}));
vi.mock('../measurements/MeasurementSelector', () => ({ default: () => null }));
vi.mock('../measurements/MeasurementSheetButtons', () => ({ default: () => null }));

import MeasurementTemplatesSetting from './MeasurementTemplatesSetting';

// seen-measurement-templates-task.md, phase 7: reordering works from the
// keyboard (real buttons, in the tab order) and a screen reader hears the
// new place.
afterEach(cleanup);

describe('MeasurementTemplatesSetting: keyboard reorder', () => {
  it('«move up» is a button in the tab order; using it moves the row and announces the new place', () => {
    render(<MeasurementTemplatesSetting tenantId="t1" canEdit />);
    const names = () => screen.getAllByRole('button', { name: /settings_page\.measurement_templates\.move_up/ }).map((b) => b.getAttribute('aria-label'));
    const before = names();
    const up = screen.getAllByRole('button', { name: /settings_page\.measurement_templates\.move_up/ })[1];
    expect(up.tagName).toBe('BUTTON');
    expect(up.getAttribute('tabindex')).not.toBe('-1');
    up.focus();
    fireEvent.click(up);
    const after = names();
    expect(after[0]).toBe(before[1]);
    expect(after[1]).toBe(before[0]);
    const live = document.querySelector('[aria-live="polite"]')!;
    expect(live.textContent).toMatch(/settings_page\.measurement_templates\.moved\|.*place=1/);
  });
});
