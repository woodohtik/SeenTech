import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * Salem's picture (seen-assistant-salem-chat-task.md, item 3): a circle in Seen's gradient
 * with «س». The same picture on the launcher, in the header, in «المبيعات» and on the profile.
 * Decorative: whatever holds it carries the name. Its ✦ went with seen-own-icons-task.md (no sparkles):
 * the gradient circle and its letter are Salem's own.
 */
export function SalemAvatar({ size = 40, ring = false, className }: { size?: number; ring?: boolean; className?: string }) {
  return (
    <span
      data-salem-avatar=""
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.47) }}
      className={cn(
        'relative shrink-0 inline-grid place-items-center rounded-full font-heading font-extrabold leading-none text-white',
        'bg-[linear-gradient(135deg,#3A88A9,#0C5675)]',
        ring && 'ring-2 ring-white/35',
        className,
      )}
    >
      س
    </span>
  );
}
