// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
import { CurtainCalculator } from './CurtainCalculator';
import { DEFAULT_CURTAIN_HEMS, type CurtainInput } from '../../utils/curtainCalc';

// seen-order-speed-number-fields-task.md, phase 3 (batch 1): the curtain's numbers are NumberFields.
afterEach(cleanup);
let last: CurtainInput | null = null;
function Calc() {
  const [v, setV] = useState<CurtainInput | null>(null);
  return <CurtainCalculator index={0} value={v} hems={DEFAULT_CURTAIN_HEMS} fabricWidthCm={null} onChange={(n) => { last = n; setV(n); }} onApplyMeters={() => {}} />;
}
const box = (label: string) => screen.getByLabelText(label) as HTMLInputElement;

describe('the curtain calculator', () => {
  it('the opening and the height open empty, «0» in grey, as text fields', () => {
    render(<Calc />);
    for (const l of ['orders.curtain.opening_width', 'orders.curtain.height']) {
      expect(box(l).type).toBe('text');
      expect(box(l).value).toBe('');
      expect(box(l).placeholder).toBe('0');
    }
  });

  it('٢٤٠ in the opening is 240; ٢٦٠٫٥ in the height is 260.5', () => {
    render(<Calc />);
    fireEvent.focus(box('orders.curtain.opening_width'));
    fireEvent.change(box('orders.curtain.opening_width'), { target: { value: '٢٤٠' } });
    fireEvent.focus(box('orders.curtain.height'));
    fireEvent.change(box('orders.curtain.height'), { target: { value: '٢٦٠٫٥' } });
    expect(last).toMatchObject({ openingWidthCm: 240, heightCm: 260.5 });
  });

  it('the fullness is held between 1 and 4 on leaving', () => {
    render(<Calc />);
    const f = box('orders.curtain.fullness');
    fireEvent.focus(f);
    fireEvent.change(f, { target: { value: '9' } });
    fireEvent.blur(f);
    expect(last!.layers[0].fullness).toBe(4);
  });
});
