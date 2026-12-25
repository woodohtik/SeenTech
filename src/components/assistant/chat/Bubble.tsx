import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, CheckCheck } from 'lucide-react';
import { cn } from '../../../lib/utils';

export interface BubbleProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'children' | 'className'> {
  /** Yours sit at the inline end (the left, in Arabic), Salem's at the start. */
  from: 'me' | 'salem';
  /** The first bubble of a group from the same side: it has the tail and the larger gap above. */
  first: boolean;
  /** "9:42 ص", inside the bubble at the bottom. */
  time?: string;
  /** Yours only: ✓ once sent, ✓✓ once Salem starts answering. */
  ticks?: 'sent' | 'read';
  /** A short word before the time, such as «من بيانات محلك». */
  note?: string;
  /** Only for the very first item of the conversation, which has no gap above. */
  flush?: boolean;
  className?: string;
  /** React 19: a ref as a prop (the list scrolls the latest question into view). */
  ref?: React.Ref<HTMLDivElement>;
  /** Round 2, item 4: the menu's arrow in the corner (a computer, on hover or focus) and the menu itself. */
  corner?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * One message, as the chat apps draw it (seen-assistant-salem-chat-task.md, items 1 and 4):
 * at most 80% wide, 7.5px corners, padding 6px 9px 8px 7px, 15px text on 20px lines, the
 * time (11px) inside at the bottom on the end side. 2px between bubbles of the same side,
 * 10px between groups.
 */
export function Bubble({ from, first, time, ticks, note, flush, className, ref, corner, children, ...rest }: BubbleProps) {
  const { t } = useTranslation();
  const mine = from === 'me';
  return (
    <div
      ref={ref}
      data-bubble={from}
      data-tail={first ? '' : undefined}
      {...rest}
      className={cn(
        'relative max-w-[80%] min-w-0 rounded-[7.5px] pt-[6px] pr-[9px] pb-[8px] pl-[7px]',
        'text-[15px] leading-[20px] text-[var(--sc-ink)] shadow-[var(--sc-shadow)] break-words',
        mine ? 'self-end bg-[var(--sc-out)]' : 'self-start bg-[var(--sc-in)]',
        first && (mine ? 'rounded-se-none' : 'rounded-ss-none'),
        flush ? 'mt-0' : first ? 'mt-[10px]' : 'mt-[2px]',
        // A phone's long press is the menu's, not the text selection's; sideways is the reply's.
        corner && 'group touch-pan-y [@media(pointer:coarse)]:select-none [-webkit-touch-callout:none]',
        className,
      )}
    >
      <span className="sr-only">{t(mine ? 'ai.you_said' : 'ai.salem_said')}</span>
      {corner}
      {children}
      {(time || ticks) && (
        <span
          data-bubble-time=""
          className="float-end relative top-[6px] ms-[10px] -mb-[4px] inline-flex items-center gap-[3px] text-[11px] leading-[15px] text-[var(--sc-muted)] whitespace-nowrap"
        >
          {note && <span>{note} ·</span>}
          {time && <span dir="auto">{time}</span>}
          {ticks && (
            <span
              role="img"
              data-ticks={ticks}
              aria-label={t(ticks === 'read' ? 'ai.tick_read' : 'ai.tick_sent')}
              className={cn('inline-flex', ticks === 'read' ? 'text-[var(--sc-tick)]' : 'text-[var(--sc-muted)]')}
            >
              {ticks === 'read' ? <CheckCheck size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
            </span>
          )}
        </span>
      )}
    </div>
  );
}
