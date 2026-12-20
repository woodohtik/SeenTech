// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../lib/direction', () => ({ useDirection: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k) }) }));
vi.mock('../../lib/compressImage', () => ({ compressForOrder: async (f: File) => f, OrderImageError: class extends Error { code = 'upload'; } }));
const upload = vi.fn();
const remove = vi.fn();
vi.mock('../../lib/orderImages', () => ({
  uploadOrderImage: (...a: unknown[]) => upload(...a),
  deleteOrderImage: (...a: unknown[]) => remove(...a),
  getOrderImageUrls: async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `https://x/${p}`])),
  isStoredOrderImagePath: (p: string) => !p.startsWith('http'),
}));

import { OrderImagesField } from './OrderImagesField';

beforeEach(() => {
  upload.mockResolvedValue('t/o/new.jpg');
  remove.mockResolvedValue(undefined);
  globalThis.URL.createObjectURL = () => 'blob:x';
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function Strip({ start = ['t/o/a.jpg'] }: { start?: string[] }) {
  const [value, setValue] = useState<string[]>(start);
  return <><OrderImagesField strip tenantId="t" orderId="o" value={value} onChange={setValue} /><output data-testid="value">{value.join(',')}</output></>;
}

// seen-order-notes-photos-visible-task.md: on the page, the photos are one «إرفاق صورة» and a 44px picture each.
describe('the photos as a strip on the page', () => {
  it('one «إرفاق صورة» button, a small picture for each photo with its ×, no long hint', async () => {
    render(<Strip />);
    expect(screen.getByRole('button', { name: 'orders.notes_panel.attach' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'orders.images.take_photo' })).toBeNull();
    expect(screen.queryByText('orders.images.hint')).toBeNull();
    const thumbs = document.querySelectorAll('[data-photo-thumb]');
    expect(thumbs).toHaveLength(1);
    expect(thumbs[0].className).toContain('size-11');
    await waitFor(() => expect(thumbs[0].querySelector('img')!.getAttribute('src')).toBe('https://x/t/o/a.jpg'));
  });

  it('a photo added is uploaded and joins the order; × takes it away again', async () => {
    render(<Strip />);
    const input = screen.getByTestId('order-images-input') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(screen.getByTestId('value').textContent).toBe('t/o/a.jpg,t/o/new.jpg'));
    expect(document.querySelectorAll('[data-photo-thumb]')).toHaveLength(2);
    fireEvent.click(screen.getAllByRole('button', { name: 'orders.images.remove' })[0]);
    expect(screen.getByTestId('value').textContent).toBe('t/o/new.jpg');
    expect(remove).toHaveBeenCalledWith('t/o/a.jpg');
  });

  it('six photos go on to a second line: the strip does not scroll sideways (golden 23: nothing on the page has a scroll of its own)', () => {
    render(<Strip start={['a', 'b', 'c', 'd', 'e', 'f'].map((x) => `t/o/${x}.jpg`)} />);
    const row = document.querySelector('[data-order-photos]')!;
    expect(row.className).toContain('flex-wrap');
    expect(row.className).not.toMatch(/overflow-(x-)?(auto|scroll)/);
    expect(row.querySelectorAll('[data-photo-thumb]')).toHaveLength(6);
  });

  it('the button presses the file picker', () => {
    render(<Strip start={[]} />);
    const input = screen.getByTestId('order-images-input') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'orders.notes_panel.attach' }));
    expect(click).toHaveBeenCalled();
    expect(document.querySelectorAll('[data-photo-thumb]')).toHaveLength(0);
  });
});
