// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ i18n: { language: 'ar' }, t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k) }),
}));
vi.mock('../../ui/VoiceMicButton', () => ({ VoiceMicButton: ({ onResult, inField }: any) => <button type="button" data-mic data-in-field={inField ? '' : undefined} onClick={() => onResult('كلام')}>mic</button> }));
vi.mock('../OrderImagesField', () => ({
  OrderImagesField: ({ value, strip, onChange }: { value: string[]; strip?: boolean; onChange: (v: string[]) => void }) => (
    <div data-testid={strip ? 'photos-strip' : 'photos-field'}>
      {value.length}
      <button type="button" onClick={() => onChange([...value, `p${value.length + 1}`])}>{strip ? 'add-in-strip' : 'add-in-window'}</button>
    </div>
  ),
}));

import { OrderNotesPanel } from './OrderNotesPanel';
import { addSpoken } from './OrderExtras';

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

// seen-order-notes-photos-visible-task.md: the two notes and the photos are on the page, under the payment box.
function Panel({ compact, voice = true }: { compact: boolean; voice?: boolean }) {
  const { register, getValues, setValue, watch } = useForm<any>({ defaultValues: { notes: '', invoiceNote: '', images: ['a'] } });
  return (
    <div>
      <OrderNotesPanel compact={compact} register={register} notes={watch('notes')} invoiceNote={watch('invoiceNote')}
        onVoice={voice ? (name, text) => setValue(name, addSpoken(name, getValues(name), text)) : undefined}
        images={{ tenantId: 't', orderId: 'o', value: watch('images'), onChange: (next) => setValue('images', next) }} />
      <button type="button" onClick={() => { document.getElementById('out')!.textContent = JSON.stringify(getValues()); }}>read</button>
      <pre id="out" />
    </div>
  );
}
const read = () => { fireEvent.click(screen.getByText('read')); return JSON.parse(document.getElementById('out')!.textContent!); };
const operator = () => document.getElementById('order-notes') as HTMLTextAreaElement;
const customer = () => document.getElementById('order-invoice-note') as HTMLTextAreaElement;

describe('a tall column: each note with its title, then the photos', () => {
  it('«ملاحظة للمشغل» then «ملاحظة للعميل» then the photos, no window anywhere', () => {
    render(<Panel compact={false} />);
    const panel = document.querySelector('[data-order-notes-panel]')!;
    expect(panel.getAttribute('data-order-notes-panel')).toBe('tall');
    expect(screen.getByLabelText('orders.notes_panel.operator')).toBe(operator());
    expect(screen.getByLabelText('orders.notes_panel.customer')).toBe(customer());
    const order = [...panel.querySelectorAll('#order-notes, #order-invoice-note, [data-testid="photos-strip"]')].map((e) => e.id || 'photos');
    expect(order).toEqual(['order-notes', 'order-invoice-note', 'photos']);
    // who sees each one
    expect(document.getElementById(operator().getAttribute('aria-describedby')!)!.textContent).toBe('orders.notes_panel.operator_hint');
    expect(document.getElementById(customer().getAttribute('aria-describedby')!.split(' ')[0])!.textContent).toBe('orders.notes_panel.customer_hint');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /orders\.notes_panel\.camera/ })).toBeNull();
  });

  it('each starts one line and grows with what is written, up to five lines', () => {
    render(<Panel compact={false} />);
    for (const field of [operator(), customer()]) {
      expect(field.rows).toBe(1);
      expect(field.className).toContain('[field-sizing:content]');
      expect(field.className).toContain('max-h-[118px]');
    }
  });

  it('typed in, it is the order\'s own value; the note for the customer stops at 200 and counts from 150', () => {
    render(<Panel compact={false} />);
    fireEvent.change(operator(), { target: { value: 'الكبك مزدوج' } });
    fireEvent.change(customer(), { target: { value: 'الاستلام بعد العيد' } });
    expect(read()).toMatchObject({ notes: 'الكبك مزدوج', invoiceNote: 'الاستلام بعد العيد' });
    expect(customer().maxLength).toBe(200);
    expect(document.querySelector('[data-invoice-note-count]')).toBeNull();
    fireEvent.change(customer(), { target: { value: 'ن'.repeat(149) } });
    expect(document.querySelector('[data-invoice-note-count]')).toBeNull();
    fireEvent.change(customer(), { target: { value: 'ن'.repeat(150) } });
    expect(document.querySelector('[data-invoice-note-count]')!.textContent).toBe('orders.invoice_note.counter:150');
  });

  it('the microphone inside each field adds to that field', () => {
    render(<Panel compact={false} />);
    fireEvent.change(operator(), { target: { value: 'بدون جيب' } });
    fireEvent.click(customer().parentElement!.querySelector('[data-mic]')!);
    fireEvent.click(operator().parentElement!.querySelector('[data-mic]')!);
    expect(read()).toMatchObject({ notes: 'بدون جيب كلام', invoiceNote: 'كلام' });
  });

  it('no microphone where the browser has none', () => {
    render(<Panel compact={false} voice={false} />);
    expect(document.querySelector('[data-mic]')).toBeNull();
  });

  it('the photos are the strip on the page, added to the order\'s photos', () => {
    render(<Panel compact={false} />);
    expect(screen.getByTestId('photos-strip').textContent).toContain('1');
    fireEvent.click(screen.getByText('add-in-strip'));
    expect(read().images).toEqual(['a', 'p2']);
  });
});

describe('a short column: one line, the camera with the count', () => {
  // golden 23 on 0098c77a: the microphone's box, the camera's wider press area and a frame round the line held more than they showed.
  it('nothing past its own box: no frame round the line, the microphone fills its corner, the camera is only its 38px', () => {
    render(<Panel compact />);
    const panel = document.querySelector('[data-order-notes-panel]')!;
    expect(panel.className).not.toMatch(/(^| )(border|p-1|rounded-2xl)( |$)/);
    const mics = document.querySelectorAll('[data-mic]');
    expect(mics).toHaveLength(2);
    for (const mic of mics) expect(mic.hasAttribute('data-in-field')).toBe(true);
    const camera = screen.getByRole('button', { name: 'orders.notes_panel.camera:1' });
    expect(camera.className).not.toContain('after:');
    expect(camera.hasAttribute('data-touch-ok')).toBe(false);
    // 38px on a phone as on a computer (the mockup's): a phone's short «الدفع» has no room for 44
    for (const f of [operator(), customer()]) {
      expect(f.className).toContain('h-[38px]');
      expect(f.className).not.toContain('max-[899px]:h-11');
    }
  });

  it('a title is not cut to a box shorter than its words (golden 23: its 22px in 20)', () => {
    render(<Panel compact={false} />);
    for (const id of ['order-notes', 'order-invoice-note']) {
      const row = document.querySelector(`label[for="${id}"]`)!.parentElement!;
      expect(row.className).not.toMatch(/(^| )h-\d/);
      expect(row.className).toContain('min-h-5');
    }
  });

  it('both fields in one row, each named by its placeholder; the camera says how many photos', () => {
    render(<Panel compact />);
    const panel = document.querySelector('[data-order-notes-panel]')!;
    expect(panel.getAttribute('data-order-notes-panel')).toBe('compact');
    expect(operator().placeholder).toBe('orders.notes_panel.operator');
    expect(customer().placeholder).toBe('orders.notes_panel.customer_placeholder');
    // the titles are still there for a screen reader
    expect(screen.getByLabelText('orders.notes_panel.operator')).toBe(operator());
    expect(document.querySelector('label[for="order-notes"]')!.className).toContain('sr-only');
    const camera = screen.getByRole('button', { name: 'orders.notes_panel.camera:1' });
    expect(camera.querySelector('[data-photo-count]')!.textContent).toBe('1');
    expect(screen.queryByTestId('photos-strip')).toBeNull();
  });

  it('a field is one line over the page, and grows over it while written in (the page does not move)', () => {
    render(<Panel compact />);
    for (const field of [operator(), customer()]) {
      const box = field.parentElement!;
      expect(box.className).toContain('h-[38px]');
      expect(field.className).toContain('absolute');
      expect(field.className).toContain('bottom-0');
      expect(field.className).toContain('focus:h-[110px]');
      expect(field.className).toContain('min-h-0');
      expect(field.className).not.toContain('[field-sizing:content]');
    }
    // left, what was written is one line ending in «…», drawn over the field and hidden while it is written in
    expect(operator().parentElement!.querySelector('[data-note-rest]')).toBeNull();
    fireEvent.change(operator(), { target: { value: 'الكبك مزدوج، والتطريز خفيف على الصدر' } });
    const rest = operator().parentElement!.querySelector('[data-note-rest]')!;
    expect(rest.textContent).toBe('الكبك مزدوج، والتطريز خفيف على الصدر');
    expect(rest.className).toContain('truncate');
    expect(rest.className).toContain('peer-focus:hidden');
    expect(operator().className).toContain('text-transparent');
    expect(operator().className).toContain('focus:text-content');
  });

  it('the camera opens the photos window, its field the same photos', () => {
    render(<Panel compact />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'orders.notes_panel.camera:1' }));
    expect(screen.getByRole('dialog', { name: 'orders.illustration_images' })).toBeTruthy();
    fireEvent.click(screen.getByText('add-in-window'));
    expect(read().images).toEqual(['a', 'p2']);
    expect(screen.getByRole('button', { name: 'orders.notes_panel.camera:2' })).toBeTruthy();
  });

  it('what was typed stays when the column changes shape', () => {
    const { rerender } = render(<Panel compact />);
    fireEvent.change(customer(), { target: { value: 'الاستلام بعد العيد' } });
    rerender(<Panel compact={false} />);
    expect(customer().value).toBe('الاستلام بعد العيد');
  });
});
