import React from 'react';
import { Sparkle } from 'lucide-react';
import { cn } from '../../../lib/utils';

/**
 * Salem's picture (seen-assistant-salem-chat-task.md, item 3): a circle in Seen's gradient
 * with «س», and a small ✦ on it so it reads as an AI assistant. The same picture on the
 * launcher, in the header, in «المبيعات» and on the profile. Decorative: whatever holds it
 * carries the name.
 */
export function SalemAvatar({ size = 40, ring = false, className }: { size?: number; ring?: boolean; className?: string }) {
  const badge = size >= 80 ? Math.round(size * 0.28) : Math.max(12, Math.round(size * 0.4));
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
      <span
        style={{ width: badge, height: badge }}
        className="absolute bottom-0 start-0 inline-grid place-items-center rounded-full bg-white text-[#0B5A7A] shadow-[0_1px_3px_rgba(0,0,0,.2)]"
      >
        <Sparkle size={Math.round(badge * 0.62)} fill="currentColor" strokeWidth={1.5} />
      </span>
    </span>
  );
}
