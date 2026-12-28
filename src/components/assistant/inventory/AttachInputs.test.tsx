// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from '../../../i18n/locales/ar.json';

// seen-salem-actions-inventory-task.md, phase 4: the file is read here, in the page. Salem gets the
// summary and the first 5 rows; the rows stay in this page; over 5MB or another type is refused.
// seen-salem-employee-task.md, phase 2: the inputs sit behind the message box's «+» and camera.
vi.mock('./useInventoryActionContext', () => ({
  useInventoryActionContext: () => ({
    tenantId: 't1', currentStaff: null, categories: [],
    categoryOptions: [{ value: 'ready_made', label: 'جاهز' }],
    loadBranches: async () => [],
    loadTaken: async () => ({ skus: new Set<string>(), barcodes: new Set<string>() }),
  }),
}));
const toastError = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ handleError: vi.fn(), error: toastError, success: vi.fn() }) }));

import { AttachInputs } from './AttachInputs';
import { importFileFor } from './importFile';

beforeAll(async () => {
  await i18n.use(initReactI18next).init({ lng: 'ar', resources: { ar: { translation: ar } }, interpolation: { escapeValue: false } });
});
beforeEach(() => toastError.mockReset());
afterEach(cleanup);

const pick = async (file: File) => {
  const input = document.querySelector('[data-attach-input]') as HTMLInputElement;
  await act(async () => { fireEvent.change(input, { target: { files: [file] } }); });
};

const Inputs = ({ onSend = vi.fn(), onPhoto = vi.fn() }: { onSend?: (...a: unknown[]) => unknown; onPhoto?: (f: File) => void }) => (
  <AttachInputs onSend={onSend as never} onPhoto={onPhoto} />
);

describe('AttachInputs', () => {
  it('only xlsx, xls and csv are offered for the sheet; images for the photo; the camera opens the back camera', () => {
    render(<Inputs />);
    expect((document.querySelector('[data-attach-input]') as HTMLInputElement).accept).toBe('.xlsx,.xls,.csv');
    expect((document.querySelector('[data-photo-input]') as HTMLInputElement).accept).toBe('image/*');
    const camera = document.querySelector('[data-camera-input]') as HTMLInputElement;
    expect(camera.accept).toBe('image/*');
    expect(camera.getAttribute('capture')).toBe('environment');
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('pick opens the right input', () => {
    const ref = React.createRef<import('./AttachInputs').AttachInputsHandle>();
    render(<AttachInputs ref={ref} onSend={vi.fn()} onPhoto={vi.fn()} />);
    const clicks: string[] = [];
    for (const sel of ['data-attach-input', 'data-photo-input', 'data-camera-input']) {
      (document.querySelector(`[${sel}]`) as HTMLInputElement).click = () => { clicks.push(sel); };
    }
    ref.current!.pick('sheet'); ref.current!.pick('photo'); ref.current!.pick('camera');
    expect(clicks).toEqual(['data-attach-input', 'data-photo-input', 'data-camera-input']);
  });

  it('a photo goes to onPhoto, not to Salem', async () => {
    const onSend = vi.fn();
    const onPhoto = vi.fn();
    render(<Inputs onSend={onSend} onPhoto={onPhoto} />);
    const photo = new File(['x'], 'قماش.jpg', { type: 'image/jpeg' });
    await act(async () => { fireEvent.change(document.querySelector('[data-camera-input]')!, { target: { files: [photo] } }); });
    expect(onPhoto).toHaveBeenCalledWith(photo);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('over 5MB: refused, nothing sent', async () => {
    const onSend = vi.fn();
    render(<Inputs onSend={onSend} />);
    const big = new File(['x'], 'كبير.xlsx');
    Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 });
    await pick(big);
    expect(toastError).toHaveBeenCalledWith(ar.ai.inventory.attach_too_big);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('another type: refused', async () => {
    const onSend = vi.fn();
    render(<Inputs onSend={onSend} />);
    await pick(new File(['x'], 'صورة.pdf'));
    expect(toastError).toHaveBeenCalledWith(ar.ai.inventory.attach_bad_type);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('a 30-row file: Salem gets the summary with 5 rows; the bubble shows the name and size; the rows stay here', async () => {
    const lines = ['الاسم,سعر البيع,التصنيف,الموسم'];
    for (let i = 1; i <= 30; i++) lines.push(`منتج ${i},${10 + i},جاهز,أبيض`);
    const file = new File([lines.join('\n')], 'منتجات.csv', { type: 'text/csv' });
    const onSend = vi.fn(() => true);
    render(<Inputs onSend={onSend} />);
    await pick(file);
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1));
    const [summary, extra] = onSend.mock.calls[0] as unknown as [string, { attachment: { name: string; size: number } }];
    expect(extra.attachment).toEqual({ name: 'منتجات.csv', size: file.size });
    expect(summary).toContain('منتجات.csv');
    expect(summary).toContain('منتج 5');
    expect(summary).not.toContain('منتج 6');
    expect(summary).toContain('«الموسم» ← ما له حقل');
    const id = /رقم الملف: ([^\]]+)\]/.exec(summary)![1];
    expect(importFileFor(id)!.sheet.raw).toHaveLength(31);
  });
});
