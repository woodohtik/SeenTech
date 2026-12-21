// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'ar' }, t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k) }),
}));
const field = { mounts: 0 };
vi.mock('../OrderImagesField', () => ({
  OrderImagesField: ({ value }: { value: string[] }) => {
    React.useEffect(() => { field.mounts += 1; }, []);
    return <div data-testid="images-field">{value.length}</div>;
  },
}));

import { OrderImagesWindow, OrderMoreMenu, OrderOccasionButton, addSpoken, INVOICE_NOTE_MAX } from './OrderExtras';
import { OrderWindow } from './OrderWindow';

afterEach(() => { cleanup(); document.body.innerHTML = ''; field.mounts = 0; });

// seen-order-notes-photos-visible-task.md: the notes and the photos are on the page; a women's shop's occasion stays a button.
describe('the occasion button', () => {
  it('named under the card, an icon with its name in the top line; a dot once one is set', () => {
    const onOpen = vi.fn();
    const { rerender } = render(<OrderOccasionButton variant="row" set={false} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.occasion' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button').getAttribute('aria-haspopup')).toBe('dialog');
    expect(screen.getByRole('button').querySelector('.rounded-full')).toBeNull();
    rerender(<OrderOccasionButton variant="icons" set onOpen={onOpen} />);
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('orders.fit.occasion');
    expect(screen.getByRole('button').querySelector('.rounded-full')).toBeTruthy();
  });
});

describe('the page\'s ⋯', () => {
  function More() {
    const { register, getValues } = useForm<any>({ defaultValues: { isTest: false } });
    return (
      <div>
        <OrderMoreMenu register={register} />
        <button onClick={() => { document.getElementById('out')!.textContent = JSON.stringify(getValues()); }}>read</button>
        <pre id="out" />
      </div>
    );
  }

  it('«بيانات تجريبية» is in it, the whole menu marked a test tool; the box stays in the page while it is closed', () => {
    render(<More />);
    const menu = document.getElementById('order-more-menu')!;
    expect(menu.hidden).toBe(true);
    expect(document.getElementById('order-is-test')).toBeTruthy();
    expect(document.querySelector('[data-order-more]')!.hasAttribute('data-test-tool')).toBe(true);
    const more = screen.getByRole('button', { name: 'orders.notes_panel.more' });
    fireEvent.click(more);
    expect(menu.hidden).toBe(false);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(document.getElementById('order-is-test')!);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menu.hidden).toBe(true);
    fireEvent.click(screen.getByText('read'));
    expect(JSON.parse(document.getElementById('out')!.textContent!)).toEqual({ isTest: true });
    // a press outside closes it too
    fireEvent.click(more);
    fireEvent.mouseDown(document.body);
    expect(menu.hidden).toBe(true);
  });
});

describe('the new order\'s windows', () => {
  it('the spoken words: added after a space; the note on the invoice cut at 200', () => {
    expect(INVOICE_NOTE_MAX).toBe(200);
    expect(addSpoken('notes', 'بدون جيب', 'كلام')).toBe('بدون جيب كلام');
    expect(addSpoken('notes', '', 'كلام')).toBe('كلام');
    expect(addSpoken('invoiceNote', 'ن'.repeat(198), 'كلام')).toBe(`${'ن'.repeat(198)} ك`);
    expect(addSpoken('notes', 'ن'.repeat(198), 'كلام')).toHaveLength(203);
  });

  it('the photos field stays alive while its window is closed (a photo may still be uploading)', () => {
    const props = { tenantId: 't', orderId: 'o', value: ['a', 'b'], onChange: () => {} };
    const { rerender } = render(<OrderImagesWindow open={false} onClose={() => {}} {...props} />);
    expect(screen.getByTestId('images-field').textContent).toBe('2');
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<OrderImagesWindow open onClose={() => {}} {...props} />);
    expect(screen.getByRole('dialog', { name: 'orders.illustration_images' })).toBeTruthy();
    rerender(<OrderImagesWindow open={false} onClose={() => {}} {...props} />);
    expect(field.mounts).toBe(1);
  });

  it('a window closes by «تم», ×, Esc and a press outside; closed, a plain one is not in the page', () => {
    const onClose = vi.fn();
    const { rerender } = render(<OrderWindow open onClose={onClose} title="قماش ثوب 1" name="fabric"><p>inside</p></OrderWindow>);
    const dialog = screen.getByRole('dialog', { name: 'قماش ثوب 1' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.querySelector('[data-order-window="fabric"]')!.textContent).toBe('inside');
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.done' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.mouseDown(dialog.parentElement!);
    expect(onClose).toHaveBeenCalledTimes(4);
    // a press inside is not a press outside
    fireEvent.mouseDown(dialog);
    expect(onClose).toHaveBeenCalledTimes(4);
    rerender(<OrderWindow open={false} onClose={onClose} title="قماش ثوب 1" name="fabric"><p>inside</p></OrderWindow>);
    expect(screen.queryByText('inside')).toBeNull();
  });
});
