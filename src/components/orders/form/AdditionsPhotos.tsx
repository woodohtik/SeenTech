import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera } from 'lucide-react';
import { getOrderImageUrls, isStoredOrderImagePath } from '../../../lib/orderImages';
import { OrderImagesField } from '../OrderImagesField';
import { ADDITIONS_IMAGES_MAX } from '../additionsImages';
import { OrderWindow } from './OrderWindow';

export interface AdditionsPhotosProps {
  tenantId: string;
  /** The order's folder (the same as its photos'). */
  orderId: string;
  /** The piece's photos: storage paths. */
  value: string[];
  onChange: (next: string[]) => void;
  /** A photo is still being compressed or uploaded (the order waits). */
  onBusyChange?: (busy: boolean) => void;
  /** Uploaded in this form session: removed again if the order is not saved. */
  onUploaded?: (path: string) => void;
}

/**
 * A photo for «إضافات أخرى» (seen-order-inline-customer-task.md, item 3), inside its field: the camera, and the first
 * photo beside it with how many there are. Both open the order's own photo picker (camera, gallery or a drop; the
 * same compressing and upload), three at most, each with its ×. The window stays alive while closed: a photo still
 * uploading is not dropped. The photos are the piece's (`attributes.additions_images`), kept by «حفظ الطلب».
 */
export function AdditionsPhotos({ tenantId, orderId, value, onChange, onBusyChange, onUploaded }: AdditionsPhotosProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState('');
  const head = value[0] ?? '';
  useEffect(() => {
    let alive = true;
    if (!head) { setFirst(''); return undefined; }
    if (!isStoredOrderImagePath(head)) { setFirst(head); return undefined; }
    getOrderImageUrls([head]).then((got) => { if (alive) setFirst(got[head] ?? ''); }).catch(() => undefined);
    return () => { alive = false; };
  }, [head]);
  // Its piece closed while a photo was uploading (another piece chosen): the order does not wait for it forever.
  const busy = useRef(onBusyChange);
  busy.current = onBusyChange;
  useEffect(() => () => busy.current?.(false), []);

  return (
    <>
      <span className="pointer-events-none absolute inset-y-0 end-1 flex items-center gap-1">
        {value.length > 0 && (
          <button type="button" data-additions-thumb="" onClick={() => setOpen(true)} aria-label={t('orders.fit.additions_photos_open', { n: value.length })}
            title={t('orders.fit.additions_photos_open', { n: value.length })}
            className="pointer-events-auto relative size-9 shrink-0 rounded-lg border border-border bg-surface-muted">
            {first && <img src={first} alt="" className="size-full rounded-lg object-cover" referrerPolicy="no-referrer" />}
            <span aria-hidden="true" className="absolute -top-1.5 -end-1.5 grid size-5 place-items-center rounded-full bg-brand text-sm leading-none font-black text-white">{value.length}</span>
          </button>
        )}
        <button type="button" onClick={() => setOpen(true)} aria-label={t('orders.fit.additions_photo_attach')} title={t('orders.fit.additions_photo_attach')} data-additions-camera=""
          className="pointer-events-auto grid size-10 shrink-0 place-items-center rounded-lg text-brand hover:bg-brand/10">
          <Camera size={20} aria-hidden="true" />
        </button>
      </span>
      <OrderWindow open={open} onClose={() => setOpen(false)} title={t('orders.fit.additions_photos')} keepMounted name="additions-photos">
        <OrderImagesField tenantId={tenantId} orderId={orderId} value={value} onChange={onChange} onBusyChange={onBusyChange} onUploaded={onUploaded} max={ADDITIONS_IMAGES_MAX} />
      </OrderWindow>
    </>
  );
}

export default AdditionsPhotos;
