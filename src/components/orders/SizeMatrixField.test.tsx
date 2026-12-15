// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => (o?.size ? `${k}:${o.size}` : k) }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
import { DEFAULT_SIZE_SETTINGS, SizeMatrixField } from './SizeMatrixField';

// seen-order-speed-number-fields-task.md, phase 3 (batch 1): each size's pieces and metres are NumberFields.
afterEach(cleanup);
let last: { total: number; meters: number } | null = null;
function Matrix() {
  const [v, setV] = useState<any>(null);
  return <SizeMatrixField index={0} value={v} settings={DEFAULT_SIZE_SETTINGS} onChange={(m, total, meters) => { last = { total, meters }; setV(m); }} />;
}

describe('the size matrix', () => {
  it('each size opens empty, «0» in grey, as a text field; ٣ typed is 3 pieces', () => {
    render(<Matrix />);
    const first = document.querySelector<HTMLInputElement>('[data-testid="size-matrix"] input[id^="size-0-"]')!;
    expect(first.type).toBe('text');
    expect(first.inputMode).toBe('numeric');
    expect(first.value).toBe('');
    expect(first.placeholder).toBe('0');
    fireEvent.focus(first);
    fireEvent.change(first, { target: { value: '٣' } });
    expect(last!.total).toBe(3);
  });

  it('the metres of a size: ١٫٥ is 1.5', () => {
    render(<Matrix />);
    fireEvent.click(screen.getByText('orders.sizes.meters_each'));
    const first = document.querySelector<HTMLInputElement>('[data-testid="size-matrix"] input[id^="size-0-"]')!;
    fireEvent.focus(first);
    fireEvent.change(first, { target: { value: '2' } });
    const meters = screen.getAllByLabelText(/orders\.sizes\.meters_of/)[0] as HTMLInputElement;
    expect(meters.inputMode).toBe('decimal');
    fireEvent.focus(meters);
    fireEvent.change(meters, { target: { value: '١٫٥' } });
    expect(last!.meters).toBe(3);
  });
});
