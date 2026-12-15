// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../lib/supabase/client', () => ({ supabase: {} }));
vi.mock('../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));
vi.mock('../ui/SmartSelect', () => ({ SmartSelect: () => null }));
import { ServiceLineRow } from './OrderServiceLines';

// seen-order-speed-number-fields-task.md, phase 3 (batch 1): a service line's quantity and price are NumberFields.
afterEach(cleanup);

function Row({ price: p0 = 0, quantity: q0 = 1 }: { price?: number; quantity?: number }) {
  const [q, setQ] = useState(q0);
  const [p, setP] = useState(p0);
  return (
    <>
      <ServiceLineRow index={0} name="كوي" quantity={q} price={p} onQuantity={(n) => setQ(Math.max(1, n))} onPrice={setP}
        onRemove={() => {}} canRemove={false} lineTotal={q * p} />
      <output data-testid="qp">{q}x{p}</output>
    </>
  );
}
const qty = () => screen.getByLabelText('orders.edit_quantity') as HTMLInputElement;
const price = () => screen.getByLabelText('orders.piece_price') as HTMLInputElement;

describe('a service line', () => {
  it('a service with no price opens empty, «0.00» in grey; the quantity 1 stays written', () => {
    render(<Row />);
    expect(price().value).toBe('');
    expect(price().placeholder).toBe('0.00');
    expect(qty().value).toBe('1');
    expect(qty().type).toBe('text');
  });

  it('its price is shown; ٣٥ typed is 35; the quantity in Arabic digits too', () => {
    render(<Row price={20} />);
    expect(price().value).toBe('20');
    fireEvent.focus(price());
    fireEvent.change(price(), { target: { value: '٣٥' } });
    fireEvent.focus(qty());
    fireEvent.change(qty(), { target: { value: '٢' } });
    expect(screen.getByTestId('qp').textContent).toBe('2x35');
  });

  it('the quantity cleared: still the number it was on leaving', () => {
    render(<Row quantity={3} />);
    fireEvent.focus(qty());
    fireEvent.change(qty(), { target: { value: '' } });
    fireEvent.blur(qty());
    expect(qty().value).toBe('3');
  });
});
