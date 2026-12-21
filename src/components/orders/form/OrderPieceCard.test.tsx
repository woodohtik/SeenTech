// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'ar' },
    t: (k: string, o?: Record<string, unknown>) => (o?.total !== undefined ? `${k}:${o.total}` : o?.count !== undefined ? `${k}:${o.count}` : o?.piece !== undefined ? `${k}:${o.piece}` : k),
  }),
}));
vi.mock('../../ui/SmartSelect', () => ({
  SmartSelect: ({ value, onChange, options }: any) => (
    <select aria-label="fabric" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">-</option>
      {options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  ),
}));
vi.mock('../../PriceDisplay', () => ({ PriceDisplay: ({ amount }: { amount: number }) => <span>{Number(amount).toFixed(2)}</span> }));
vi.mock('../../CurrencySymbol', () => ({ CurrencySymbol: () => null }));

import { OrderPieceCard, OrderServiceCard, type OrderPieceCardProps } from './OrderPieceCard';
import type { PieceFabric } from './OrderPieceParts';
import { OrderFit } from './OrderInlinePage';

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

const FABRIC: PieceFabric = { perPieceMeters: 3.2, computedMeters: 6.4, totalMeters: 6.4, isManual: false, consumedMeters: 6.4, isExternal: false, hasFabric: true, contentUnit: 'meter' };
let values: () => any = () => ({});

// The card inside a real form, as the order page holds it: what is typed must be in the form's values.
function Card(props: Partial<OrderPieceCardProps> & { fabricOf?: (item: any) => PieceFabric }) {
  const { register, setValue, watch, getValues } = useForm<any>({
    defaultValues: { items: [{ garmentType: 'ثوب', quantity: 2, price: 250, fabric: 'قطن', fabricId: 'f1', fabricManual: false, consumedMeters: 0, attributes: {} }] },
  });
  values = getValues;
  const item = watch('items.0');
  const { fabricOf, ...rest } = props;
  return (
    <OrderPieceCard
      index={0} item={item} register={register} setValue={setValue as any} pieceName="ثوب 1" typePlaceholder="النوع"
      fabricOptions={[{ value: 'f1', label: 'قطن' }, { value: 'f2', label: 'صوف' }]} fabricValue={item.fabricId}
      onFabric={(v) => setValue('items.0.fabricId', v)}
      fabric={fabricOf ? fabricOf(item) : FABRIC} showFabric unit="م" fabricHint="hint" canRemove onRemove={() => {}}
      {...rest}
    />
  );
}

// seen-order-measure-inline-task.md, phase 2 (ب-1): the chosen piece's card over the payment has everything its row had
// (the list of phase 0) -- each field still reaches the order.
describe('the chosen piece\'s card on the new order', () => {
  it('the type, the quantity, the price and the fabric are the order\'s own fields', () => {
    render(<Card />);
    fireEvent.change(screen.getByLabelText('orders.item_type'), { target: { value: 'بشت' } });
    fireEvent.change(screen.getByLabelText('orders.piece_price'), { target: { value: '300' } });
    fireEvent.change(screen.getByLabelText('fabric'), { target: { value: 'f2' } });
    fireEvent.click(screen.getByRole('button', { name: 'orders.increase_quantity' }));
    expect(values().items[0]).toMatchObject({ garmentType: 'بشت', price: 300, fabricId: 'f2', quantity: 3 });
  });

  it('the line\'s total is the quantity by the price', () => {
    render(<Card />);
    expect(screen.getByLabelText('orders.line_measure.total').textContent).toBe('500.00');
    fireEvent.click(screen.getByRole('button', { name: 'orders.increase_quantity' }));
    expect(screen.getByLabelText('orders.line_measure.total').textContent).toBe('750.00');
  });

  it('the quantity is whole pieces, never under one', () => {
    render(<Card />);
    const qty = screen.getByLabelText('orders.quantity_pieces');
    fireEvent.change(qty, { target: { value: '4.7' } });
    expect(values().items[0].quantity).toBe(4);
    fireEvent.change(qty, { target: { value: '' } });
    fireEvent.blur(qty);
    expect(values().items[0].quantity).toBe(1);
    expect((screen.getByRole('button', { name: 'orders.decrease_quantity' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('the fabric\'s metres are a line under its name; pressed, they are set by hand in a window, and can go back', () => {
    const fabricOf = (item: any): PieceFabric => (item.fabricManual
      ? { ...FABRIC, isManual: true, totalMeters: Number(item.consumedMeters), consumedMeters: Number(item.consumedMeters) }
      : FABRIC);
    render(<Card fabricOf={fabricOf} />);
    const line = () => document.getElementById('order-item-0-fabric-line')!;
    expect(line().textContent).toBe('orders.fit.fabric_auto:6.40');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(line());
    expect(screen.getByRole('dialog', { name: 'orders.fit.fabric_title:ثوب 1' })).toBeTruthy();
    const input = document.getElementById('order-item-0-fabric-total') as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '7.5' } });
    expect(values().items[0]).toMatchObject({ consumedMeters: 7.5, fabricManual: true });
    expect(line().textContent).toBe('orders.fit.fabric_manual:7.50');
    fireEvent.click(screen.getByRole('button', { name: /orders\.fabric_reset/ }));
    expect(values().items[0]).toMatchObject({ consumedMeters: 0, fabricManual: false });
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('without a figure for the metres the line asks for them; the customer\'s own cloth is not typed', () => {
    const { unmount } = render(<Card fabric={{ ...FABRIC, perPieceMeters: null, computedMeters: null, totalMeters: null }} />);
    expect(document.getElementById('order-item-0-fabric-line')!.textContent).toBe('orders.fit.fabric_needed');
    unmount();
    render(<Card fabric={{ ...FABRIC, isExternal: true }} />);
    fireEvent.click(document.getElementById('order-item-0-fabric-line')!);
    expect(screen.getByText('orders.fabric_external_note')).toBeTruthy();
    expect(document.getElementById('order-item-0-fabric-total')).toBeNull();
  });

  it('no metres line where the shop does not deduct fabric', () => {
    render(<Card showFabric={false} />);
    expect(document.getElementById('order-item-0-fabric-line')).toBeNull();
  });

  it('the activity\'s own fields are behind «تفاصيل», with how many are filled; a missing one marks the button', () => {
    const { rerender } = render(<Card details={<input aria-label="اللون" />} detailsFilled={2} />);
    const button = document.getElementById('order-item-0-details')!;
    expect(button.getAttribute('aria-label')).toBe('orders.fit.details_count:2');
    expect(button.getAttribute('aria-invalid')).toBe('false');
    expect(screen.queryByLabelText('اللون')).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole('dialog', { name: 'orders.fit.details_title:ثوب 1' })).toBeTruthy();
    expect(screen.getByLabelText('اللون')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<Card details={<input aria-label="اللون" />} errors={{ attributes: { color: { message: 'x' } } }} />);
    expect(document.getElementById('order-item-0-details')!.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById('order-item-0-details')!.getAttribute('aria-label')).toBe('orders.fit.details');
  });

  it('no «تفاصيل» where the activity has no fields, and no button for the measurements: they are on the page', () => {
    render(<Card />);
    expect(document.getElementById('order-item-0-details')).toBeNull();
    expect(document.getElementById('order-item-0-measure')).toBeNull();
  });

  it('a wrong field is marked on the card; the only piece has no bin', () => {
    const onRemove = vi.fn();
    const { rerender } = render(<Card errors={{ garmentType: { message: 'x' }, price: { message: 'x' } }} onRemove={onRemove} />);
    expect(screen.getByLabelText('orders.item_type').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText('orders.piece_price').getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'common.delete' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    rerender(<Card canRemove={false} />);
    expect(screen.queryByRole('button', { name: 'common.delete' })).toBeNull();
  });

  // seen-order-speed-number-fields-task.md, phase 3 (batch 1): NumberField.
  it('a price of 0 opens empty, «0.00» in grey; the quantity 1 stays written', () => {
    function Fresh() {
      const { register, setValue, watch } = useForm<any>({ defaultValues: { items: [{ garmentType: '', quantity: 1, price: 0, attributes: {} }] } });
      const item = watch('items.0');
      return <OrderPieceCard index={0} item={item} register={register} setValue={setValue as any} pieceName="ثوب 1" typePlaceholder="النوع"
        fabricOptions={[]} fabricValue="" onFabric={() => {}} fabric={FABRIC} showFabric={false} unit="م" fabricHint="hint" canRemove={false} onRemove={() => {}} />;
    }
    render(<Fresh />);
    const price = screen.getByLabelText('orders.piece_price') as HTMLInputElement;
    expect(price.value).toBe('');
    expect(price.placeholder).toBe('0.00');
    expect((screen.getByLabelText('orders.quantity_pieces') as HTMLInputElement).value).toBe('1');
  });

  it('٢٥٠ in the price is 250; a quantity typed in Arabic digits too', () => {
    render(<Card />);
    const price = screen.getByLabelText('orders.piece_price');
    fireEvent.focus(price);
    fireEvent.change(price, { target: { value: '٢٥٠' } });
    expect(values().items[0].price).toBe(250);
    const qty = screen.getByLabelText('orders.quantity_pieces');
    fireEvent.focus(qty);
    fireEvent.change(qty, { target: { value: '٣' } });
    expect(values().items[0].quantity).toBe(3);
  });
});

describe('a service\'s card', () => {
  it('its name, how many, its price and its total; no fabric', () => {
    const onQuantity = vi.fn(); const onPrice = vi.fn(); const onRemove = vi.fn();
    render(<OrderServiceCard index={1} name="تقصير" quantity={2} price={30} onQuantity={onQuantity} onPrice={onPrice} onRemove={onRemove} canRemove />);
    expect(screen.getByRole('heading').textContent).toContain('تقصير');
    expect(screen.getByLabelText('orders.line_measure.total').textContent).toBe('60.00');
    fireEvent.click(screen.getByRole('button', { name: 'orders.increase_quantity' }));
    expect(onQuantity).toHaveBeenCalledWith(3);
    fireEvent.change(screen.getByLabelText('orders.piece_price'), { target: { value: '45' } });
    expect(onPrice).toHaveBeenCalledWith(45);
    fireEvent.click(screen.getByRole('button', { name: 'common.delete' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('fabric')).toBeNull();
  });
});

// golden 23 on 0098c77a: on a short page the card gives 8px to the notes' line under the payment (6px inside, 4 between).
describe('the card on a short page', () => {
  it('6px inside and 4 between its lines; a tall page keeps 8 and 6', () => {
    render(<OrderFit.Provider value={{ compact: true }}><Card /></OrderFit.Provider>);
    const card = document.querySelector('[data-order-piece-card]')!;
    expect(card.className).toMatch(/(^| )p-1\.5( |$)/);
    expect(card.className).toMatch(/(^| )gap-1( |$)/);
    cleanup();
    render(<Card />);
    expect(document.querySelector('[data-order-piece-card]')!.className).toMatch(/(^| )p-2( |$)/);
    expect(document.querySelector('[data-order-piece-card]')!.className).toMatch(/(^| )gap-1\.5( |$)/);
  });
});
