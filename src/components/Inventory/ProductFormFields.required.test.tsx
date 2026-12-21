// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('./ProductImageUploader', () => ({ default: () => null }));
import ProductFormFields from './ProductFormFields';

afterEach(cleanup);
const DATA: any = {
  name: 'ثوب', category: 'other', unit: 'piece', conversionRate: 1, rollContent: 0, contentUnit: 'yard', fabricWidthCm: 0, minThreshold: 0, pricePerUnit: 200, wholesalePrice: 0,
  isService: false, addsToUrgent: false, trackRolls: false, costPrice: 60, description: '', sku: '', barcode: '', collarType: '', cuffType: '', pocketType: '', chestStyle: '',
  taxType: 'exclusive', mainImage: '', showInPos: true, supplierId: '', openingBalance: 0,
};

// seen-order-speed-number-fields-task.md, phase 3: golden paths 06 and 12 found that no product could be saved --
// the alert threshold is required and starts at 0, and a 0 shown as an empty field stops the browser's own check.
it('a new product with no alert threshold is not stopped by the browser: its 0 stays written', () => {
  function Form() {
    const [data, setData] = React.useState(DATA);
    return (
      <form>
        <ProductFormFields idPrefix="add-item" tenantId="t1" formData={data} setFormData={setData} fieldErrors={{}} setFieldErrors={() => {}} categoryPicker={{ options: [], newLabel: '' } as any} suppliersList={[]} handleError={() => {}} />
      </form>
    );
  }
  const { container } = render(<Form />);
  const threshold = container.querySelector<HTMLInputElement>('#add-item-min-threshold')!;
  expect(threshold.value).toBe('0');
  expect([...container.querySelectorAll<HTMLInputElement>('form :invalid')].map((e) => e.id)).toEqual([]);
  // Emptied and left: 0 again, not an empty field that stops the save.
  fireEvent.focus(threshold);
  fireEvent.change(threshold, { target: { value: '' } });
  fireEvent.blur(threshold);
  expect(threshold.value).toBe('0');
});
