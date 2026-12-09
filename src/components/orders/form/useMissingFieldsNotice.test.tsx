// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

const formError = vi.fn();
const clearFormErrors = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ formError, clearFormErrors }) }));

import { missingFields, useMissingFieldsNotice } from './useMissingFieldsNotice';

afterEach(() => { cleanup(); formError.mockReset(); clearFormErrors.mockReset(); });

const t = ((k: string, o?: Record<string, unknown>) => (o ? `${k}(${Object.values(o).join(',')})` : k)) as any;
const DATE_AND_FABRIC = { deliveryDate: { message: 'x' }, items: [{ fabric: { message: 'x' } }] };

let notify: (e: any) => void = () => {};
function Form({ errors }: { errors: any }) {
  notify = useMissingFieldsNotice(errors, t).notify;
  return null;
}

// seen-order-invoice-partial-payment-task.md, phase 4: «يرجى إكمال الحقول التالية…» does not stay after the fix.
describe('the missing fields\' message', () => {
  it('names the missing fields, as before', () => {
    expect(missingFields(DATE_AND_FABRIC, t)).toEqual(['orders.expected_delivery_date', 'orders.missing_item_field(orders.fabric,1)']);
    render(<Form errors={{}} />);
    act(() => notify(DATE_AND_FABRIC));
    expect(formError).toHaveBeenLastCalledWith('orders.complete_following_fields(orders.expected_delivery_date' + 'common.list_separator' + 'orders.missing_item_field(orders.fabric,1))');
  });

  it('the fabric chosen: the message names only the date; the date chosen too: it goes', () => {
    const { rerender } = render(<Form errors={DATE_AND_FABRIC} />);
    act(() => notify(DATE_AND_FABRIC));
    formError.mockClear(); clearFormErrors.mockClear();
    rerender(<Form errors={{ deliveryDate: { message: 'x' } }} />);
    expect(clearFormErrors).toHaveBeenCalledTimes(1);
    expect(formError).toHaveBeenLastCalledWith('orders.complete_following_fields(orders.expected_delivery_date)');
    formError.mockClear(); clearFormErrors.mockClear();
    rerender(<Form errors={{}} />);
    expect(clearFormErrors).toHaveBeenCalledTimes(1);
    expect(formError).not.toHaveBeenCalled();
  });

  it('nothing changes while the same fields are missing: no new message on each keystroke', () => {
    const { rerender } = render(<Form errors={DATE_AND_FABRIC} />);
    act(() => notify(DATE_AND_FABRIC));
    formError.mockClear(); clearFormErrors.mockClear();
    rerender(<Form errors={{ ...DATE_AND_FABRIC }} />);
    rerender(<Form errors={{ deliveryDate: { message: 'y' }, items: [{ fabric: { message: 'y' } }] }} />);
    expect(formError).not.toHaveBeenCalled();
    expect(clearFormErrors).not.toHaveBeenCalled();
  });

  it('a render before the form\'s errors catch up (the message\'s own) does not take it away', () => {
    const { rerender } = render(<Form errors={{}} />);
    act(() => notify(DATE_AND_FABRIC));
    clearFormErrors.mockClear(); formError.mockClear();
    rerender(<Form errors={{}} />);
    expect(clearFormErrors).not.toHaveBeenCalled();
    rerender(<Form errors={DATE_AND_FABRIC} />);
    expect(clearFormErrors).not.toHaveBeenCalled();
    rerender(<Form errors={{}} />);
    expect(clearFormErrors).toHaveBeenCalledTimes(1);
    expect(formError).not.toHaveBeenCalled();
  });

  it('leaving the order\'s page takes it away', () => {
    const { unmount } = render(<Form errors={DATE_AND_FABRIC} />);
    act(() => notify(DATE_AND_FABRIC));
    clearFormErrors.mockClear();
    unmount();
    expect(clearFormErrors).toHaveBeenCalledTimes(1);
  });

  it('a page left with no message up clears nothing of anyone else\'s', () => {
    const { unmount } = render(<Form errors={{}} />);
    unmount();
    expect(clearFormErrors).not.toHaveBeenCalled();
  });

  it('missing fields with no name of their own: the general message, gone once fixed', () => {
    const { rerender } = render(<Form errors={{ occasionDate: { message: 'x' } }} />);
    act(() => notify({ occasionDate: { message: 'x' } }));
    expect(formError).toHaveBeenLastCalledWith('orders.fill_required_fields');
    clearFormErrors.mockClear();
    rerender(<Form errors={{}} />);
    expect(clearFormErrors).toHaveBeenCalledTimes(1);
  });
});
