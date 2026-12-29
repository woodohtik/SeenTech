import React, { useState } from 'react';
import { cn } from '../../../lib/utils';

/**
 * Salem's picture (seen-salem-face-button-task.md): his face, a person in the shop as on a WhatsApp photo
 * (made by AI, not a real person's photo). One component for all six places -- the button, the phone's top
 * bar, the chat's header, past conversations, his page and «المبيعات» -- so there are never two Salems.
 * 64px and under take the small file (cropped closer to the face), larger the big one; each is fetched only
 * when its place is drawn, never with the first page. Its size is held before it loads; if it does not load,
 * the old circle with «س» in Seen's font takes its place. Decorative: whatever holds it carries the name.
 */
export const SALEM_FACE = '/assets/salem/salem-face.v1.webp';
export const SALEM_FACE_SMALL = '/assets/salem/salem-face-small.v1.webp';
export const salemFaceFor = (size: number) => (size <= 64 ? SALEM_FACE_SMALL : SALEM_FACE);

export function SalemAvatar({ size = 40, ring = false, className }: { size?: number; ring?: boolean; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      data-salem-avatar=""
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.47) }}
      className={cn(
        'relative shrink-0 inline-grid place-items-center overflow-hidden rounded-full font-heading font-extrabold leading-none text-white',
        'bg-[linear-gradient(135deg,#3A88A9,#0C5675)]',
        ring && 'ring-2 ring-white/35',
        className,
      )}
    >
      {failed ? 'س' : (
        <img
          src={salemFaceFor(size)}
          alt=""
          width={size}
          height={size}
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      )}
    </span>
  );
}
