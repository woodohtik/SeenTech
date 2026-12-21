// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const t = (k: string, o?: Record<string, unknown>) => (o?.n !== undefined ? `${k}:${o.n}` : o?.max !== undefined ? `${k}:${o.max}` : k);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t, i18n: { language: 'ar' } }) }));
vi.mock('../../../lib/direction', () => ({ useDirection: () => ({ t }), isRtlLang: () => true }));
vi.mock('../../../lib/compressImage', () => ({ compressForOrder: async (f: File) => f, OrderImageError: class extends Error { code = 'upload'; } }));
const upload = vi.fn();
vi.mock('../../../lib/orderImages', () => ({
  uploadOrderImage: (...a: unknown[]) => upload(...a),
  deleteOrderImage: async () => undefined,
  getOrderImageUrls: async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `https://x/${p}`])),
  isStoredOrderImagePath: (p: string) => !p.startsWith('http'),
}));

import { AdditionsPhotos } from './AdditionsPhotos';

// seen-order-inline-customer-task.md, item 3: «إضافات أخرى» has a camera; up to 3 photos, the first beside it with their count.
beforeEach(() => { upload.mockResolvedValue('t/o/new.webp'); globalThis.URL.createObjectURL = () => 'blob:x'; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const uploaded = vi.fn();
const busy = vi.fn();
function Harness({ start = [] as string[] }) {
  const [value, setValue] = useState<string[]>(start);
  return (
    <>
      <AdditionsPhotos tenantId="t" orderId="o" value={value} onChange={setValue} onUploaded={uploaded} onBusyChange={busy} />
      <output data-testid="value">{value.join(',')}</output>
    </>
  );
}
const camera = () => screen.getByRole('button', { name: 'orders.fit.additions_photo_attach' });

describe('AdditionsPhotos', () => {
  it('no photo: the camera only', () => {
    render(<Harness />);
    expect(camera()).toBeTruthy();
    expect(document.querySelector('[data-additions-thumb]')).toBeNull();
  });

  it('the camera opens the order\'s photo picker; a photo taken is uploaded into the order\'s folder and kept', async () => {
    render(<Harness />);
    fireEvent.click(camera());
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('orders.fit.additions_photos')).toBeTruthy();
    fireEvent.change(within(dialog).getByTestId('order-images-input'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(screen.getByTestId('value').textContent).toBe('t/o/new.webp'));
    expect(upload).toHaveBeenCalledWith(expect.anything(), 't', 'o');
    expect(uploaded).toHaveBeenCalledWith('t/o/new.webp');
  });

  it('the first photo beside the camera, with how many; pressing it opens them all', async () => {
    render(<Harness start={['t/o/1.webp', 't/o/2.webp']} />);
    const thumb = document.querySelector<HTMLButtonElement>('[data-additions-thumb]')!;
    await waitFor(() => expect(thumb.querySelector('img')!.getAttribute('src')).toBe('https://x/t/o/1.webp'));
    expect(thumb.textContent).toContain('2');
    expect(thumb.getAttribute('aria-label')).toBe('orders.fit.additions_photos_open:2');
    fireEvent.click(thumb);
    expect(screen.getByRole('dialog').querySelectorAll('li')).toHaveLength(2);
  });

  it('three at most: the picker takes no more', () => {
    render(<Harness start={['t/o/1.webp', 't/o/2.webp', 't/o/3.webp']} />);
    fireEvent.click(camera());
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'orders.images.take_photo' }).hasAttribute('disabled')).toBe(true);
    expect(within(dialog).getByText('orders.images.hint:3')).toBeTruthy();
  });

  it('the window stays alive when closed: a photo still uploading is not dropped', async () => {
    let finish: (p: string) => void = () => {};
    upload.mockImplementation(() => new Promise((r) => { finish = r; }));
    render(<Harness />);
    fireEvent.click(camera());
    fireEvent.change(screen.getByTestId('order-images-input'), { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(busy).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    finish('t/o/late.webp');
    await waitFor(() => expect(screen.getByTestId('value').textContent).toBe('t/o/late.webp'));
    expect(busy).toHaveBeenLastCalledWith(false);
  });
});
