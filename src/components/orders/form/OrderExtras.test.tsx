// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'ar' }, t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k) }),
}));
vi.mock('../../ui/VoiceMicButton', () => ({ VoiceMicButton: ({ onResult }: any) => <button type="button" onClick={() => onResult('كلام')}>mic</button> }));
const field = { mounts: 0 };
vi.mock('../OrderImagesField', () => ({
  OrderImagesField: ({ value }: { value: string[] }) => {
    React.useEffect(() => { field.mounts += 1; }, []);
    return <div data-testid="images-field">{value.length}</div>;
  },
}));

import { OrderExtraButtons, OrderImagesWindow, OrderNotesWindow } from './OrderExtras';
import { OrderWindow } from './OrderWindow';

afterEach(() => { cleanup(); document.body.innerHTML = ''; field.mounts = 0; });

// seen-quick-start-and-no-scroll-order-task.md, phase 3 item 5 (question 5): the notes
// and the photos are two small buttons that open a window.
describe('the new order\'s notes and photos buttons', () => {
  it('named buttons under the money card: how many photos, and that there are notes', () => {
    const onOpen = vi.fn();
    render(<OrderExtraButtons variant="row" hasNotes imageCount={2} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: 'common.notes: orders.fit.has_notes' }));
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.images_count:2' }));
    expect(onOpen.mock.calls.map((c) => c[0])).toEqual(['notes', 'images']);
    expect(screen.queryByRole('button', { name: /orders\.fit\.occasion/ })).toBeNull();
  });

  it('icons in the top line on a phone, each with its name; the occasion joins them for a women\'s shop', () => {
    const onOpen = vi.fn();
    render(<OrderExtraButtons variant="icons" hasNotes={false} imageCount={0} occasion={{ set: false }} onOpen={onOpen} />);
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['orders.fit.occasion', 'common.notes', 'orders.fit.images']);
    for (const b of screen.getAllByRole('button')) expect(b.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.occasion' }));
    expect(onOpen).toHaveBeenCalledWith('occasion');
  });
});

describe('the new order\'s windows', () => {
  function Notes() {
    const { register, getValues, setValue } = useForm<any>({ defaultValues: { notes: '', isTest: false } });
    const [open, setOpen] = useState(false);
    return (
      <div id="root">
        <button onClick={() => setOpen(true)}>open</button>
        <OrderNotesWindow open={open} onClose={() => setOpen(false)} register={register}
          onVoice={(text) => setValue('notes', [getValues('notes'), text].filter(Boolean).join(' '))} />
        <button onClick={() => { document.getElementById('out')!.textContent = JSON.stringify(getValues()); }}>read</button>
        <pre id="out" />
      </div>
    );
  }

  it('the notes are the order\'s own field: typed in the window, kept when it closes; the test-data box is marked', () => {
    render(<Notes />);
    // closed: in the page, hidden, and no dialog
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.getElementById('order-notes')).toBeTruthy();
    fireEvent.click(screen.getByText('open'));
    expect(screen.getByRole('dialog', { name: 'orders.general_notes' })).toBeTruthy();
    fireEvent.change(document.getElementById('order-notes')!, { target: { value: 'بدون جيب' } });
    fireEvent.click(screen.getByText('mic'));
    fireEvent.click(document.getElementById('order-is-test')!);
    expect(document.getElementById('order-is-test')!.closest('[data-test-tool]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'orders.fit.done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByText('read'));
    expect(JSON.parse(document.getElementById('out')!.textContent!)).toEqual({ notes: 'بدون جيب كلام', isTest: true });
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
