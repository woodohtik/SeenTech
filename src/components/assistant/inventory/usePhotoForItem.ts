/**
 * A photo from Salem's camera or «صورة» (seen-salem-employee-task.md, phase 2, item 4). Made 800px, at most
 * 150 KB (the variant photos' own compressor), it shows in the chat as your message and waits in this page
 * for the item being added (itemPhoto.ts): the draft that shows now, or the next one. Salem answers with a
 * ready line. These messages send no request, use no message of the day, and are never sent to the AI.
 */
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../contexts/ToastContext';
import { compressForVariant, OrderImageError } from '../../../lib/compressImage';
import type { ChatMessage } from '../types';
import { keepItemPhoto } from './itemPhoto';

interface PhotoFlow {
  hasDraft: () => boolean;
  addLocal: (messages: ChatMessage[]) => void;
}

const readAsDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

const BROWSER = { compress: (f: File) => compressForVariant(f), preview: readAsDataUrl };

export function usePhotoForItem(
  flow: PhotoFlow | null,
  deps: { compress: (f: File) => Promise<Blob>; preview: (b: Blob) => Promise<string> } = BROWSER,
) {
  const { t } = useTranslation();
  const { error: toastError } = useToast();
  return useCallback(async (file: File) => {
    if (!flow) return;
    let blob: Blob;
    let picture: string;
    try {
      blob = await deps.compress(file);
      picture = await deps.preview(blob);
    } catch (err) {
      toastError(t(`orders.images.error_${err instanceof OrderImageError ? err.code : 'compress_failed'}`));
      return;
    }
    keepItemPhoto(blob);
    const at = Date.now();
    flow.addLocal([
      { role: 'user', content: t('ai.photo_alt'), photo: picture, aside: true, at },
      { role: 'assistant', content: t(flow.hasDraft() ? 'ai.photo_on_draft' : 'ai.photo_ask'), aside: true, at },
    ]);
  }, [flow, deps, t, toastError]);
}
