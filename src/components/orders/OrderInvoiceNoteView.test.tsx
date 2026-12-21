// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

import { OrderInvoiceNoteView } from './OrderInvoiceNoteView';

afterEach(cleanup);

// seen-order-invoice-note-task.md, phase 5: the order's details show the note on its invoice, when there is one.
it('the note on the invoice, named, its lines kept; nothing when there is none', () => {
  const { container, rerender } = render(<OrderInvoiceNoteView note={'الاستلام بعد العيد\nوالقماش من العميل'} />);
  const box = container.querySelector('[data-order-invoice-note]')!;
  expect(box.querySelector('h3')!.textContent).toBe('orders.invoice_note.label');
  const text = box.querySelector('p')!;
  expect(text.textContent).toBe('الاستلام بعد العيد\nوالقماش من العميل');
  expect(text.className).toContain('whitespace-pre-line');
  rerender(<OrderInvoiceNoteView note="  " />);
  expect(container.innerHTML).toBe('');
  rerender(<OrderInvoiceNoteView note={undefined} />);
  expect(container.innerHTML).toBe('');
});
