// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const toastError = vi.fn();
vi.mock('../../../contexts/ToastContext', () => ({ useToast: () => ({ error: toastError }) }));

import { usePhotoForItem } from './usePhotoForItem';
import { clearItemPhoto, hasItemPhoto } from './itemPhoto';
import type { ChatMessage } from '../types';

afterEach(() => { cleanup(); clearItemPhoto(); toastError.mockReset(); });

// seen-salem-employee-task.md, phase 2, item 4: a photo from the camera or «صورة» shows in the chat as yours,
// waits for the item being added, and Salem answers with a ready line -- no request, no message of the day,
// nothing sent to the AI.
const flow = (draft: boolean) => {
  const added: ChatMessage[] = [];
  return { added, value: { hasDraft: () => draft, addLocal: (m: ChatMessage[]) => { added.push(...m); } } };
};
const deps = { compress: vi.fn(async (f: File) => new Blob([f.name], { type: 'image/webp' })), preview: vi.fn(async () => 'data:image/webp;base64,eA==') };
const photo = new File(['x'], 'قماش.jpg', { type: 'image/jpeg' });

describe('usePhotoForItem', () => {
  it('a draft shows: «حطيتها مع الصنف», and the photo waits for its save', async () => {
    const f = flow(true);
    const { result } = renderHook(() => usePhotoForItem(f.value, deps));
    await act(async () => { await result.current(photo); });
    expect(f.added).toEqual([
      expect.objectContaining({ role: 'user', content: 'ai.photo_alt', photo: 'data:image/webp;base64,eA==', aside: true }),
      expect.objectContaining({ role: 'assistant', content: 'ai.photo_on_draft', aside: true }),
    ]);
    expect(hasItemPhoto()).toBe(true);
  });

  it('no draft yet: «وصلت. هذي لأي صنف؟», and it waits for the next one', async () => {
    const f = flow(false);
    const { result } = renderHook(() => usePhotoForItem(f.value, deps));
    await act(async () => { await result.current(photo); });
    expect(f.added[1]).toMatchObject({ role: 'assistant', content: 'ai.photo_ask' });
    expect(hasItemPhoto()).toBe(true);
  });

  it('a file that is not a photo: refused, nothing in the chat', async () => {
    const f = flow(true);
    const { OrderImageError } = await import('../../../lib/compressImage');
    const bad = { ...deps, compress: vi.fn(async () => { throw new OrderImageError('not_image'); }) };
    const { result } = renderHook(() => usePhotoForItem(f.value, bad));
    await act(async () => { await result.current(photo); });
    expect(toastError).toHaveBeenCalledWith('orders.images.error_not_image');
    expect(f.added).toEqual([]);
    expect(hasItemPhoto()).toBe(false);
  });
});
