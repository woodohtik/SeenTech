// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import OrderMeasurementsSection from './OrderMeasurementsSection';
import ar from '../../i18n/locales/ar.json';

vi.mock('../measurements/MeasurementSheetButtons', () => ({ default: () => null }));

// seen-clothing-direction-task.md, phase 1: a women's order reads «مقاسات العميل», not «(الثوب)».
const t = ((key: string) => key.split('.').reduce<any>((o, k) => o?.[k], ar) ?? key) as any;

function show(body: 'thobe' | 'womens') {
  render(<OrderMeasurementsSection t={t} order={{ id: 'o1' } as any} orderMeasurements={() => ({})}
    capabilities={{ body_measurements: body } as any} measurementUnit={'cm' as any} />);
}

describe('the order\'s measurements heading', () => {
  afterEach(cleanup);

  it('a women\'s order: «مقاسات العميلة», no thobe', () => {
    show('womens');
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('مقاسات العميلة');
  });

  it('a men\'s order keeps «(الثوب)»', () => {
    show('thobe');
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('مقاسات العميل (الثوب)');
  });
});
