// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import OrderWorkCard from './OrderWorkCard';
import { setActiveStyleOptions } from '../../constants/styleOptions';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }),
}));

afterEach(() => { cleanup(); setActiveStyleOptions([]); });

// seen-measurement-templates-task.md, phase 5: the tailor's card names each
// line's tailoring options -- the shop's own by its name.
it('the work card lists each line\'s tailoring options by name', () => {
  setActiveStyleOptions([{ group_key: 'collarTip', option_key: 'c_ab12cd', kind: 'custom', label_ar: 'طرف المحل', label_en: null, label_ur: null, image_url: null, sort: 0, hidden: false }]);
  render(
    <OrderWorkCard
      order={{ id: 'o1', orderNumber: 7, items: [{ garmentType: 'ثوب', quantity: 1, closureType: 'snaps', collarTip: 'c_ab12cd' }] }}
      shopName="محل" fields={[]} stages={[]} showFabric
    />,
  );
  expect(screen.getByText('measurements.style.closureType.snaps')).toBeTruthy();
  expect(screen.getByText('طرف المحل')).toBeTruthy();
});
