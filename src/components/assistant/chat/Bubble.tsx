import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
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
 * The time's room on the last line of text (seen-salem-chat-buttons-task.md, phase 1). The time sits in the
 * bubble's corner (absolute, 4px from the bottom, 8px from the end) and this empty inline box -- the time's own
 * width + 8px, measured, so ✓✓, «من بيانات محلك ·» and the language all fit -- ends the last line: room beside
 * the last word, or a line of its own (the bubble grows) when that line is full. Hidden from a screen reader,
 * not selectable, no text: copy and search do not see it. A bubble whose last thing is not text (a list, a
 * file) has none, and keeps 18px under it instead (the :has() rule on the bubble).
 */
const TimeSpaceContext = createContext<number | null>(null);

export function TimeSpace() {
  const width = useContext(TimeSpaceContext);
  if (width === null) return null;
  return <span aria-hidden="true" data-time-space="" className="inline-block h-px select-none align-baseline" style={{ width: width + 8 }} />;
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
  const timeRef = useRef<HTMLSpanElement>(null);
  const hasTime = Boolean(time || ticks);
  const [timeWidth, setTimeWidth] = useState(0);
  useLayoutEffect(() => {
    const el = timeRef.current;
    if (!el) return;
    const measure = () => setTimeWidth(Math.ceil(el.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasTime]);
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
        // No room on a last line of text (a list, a file last): 18px under it for the time.
        hasTime && '[&:not(:has([data-time-space]))]:pb-[26px]',
        // A phone's long press is the menu's, not the text selection's; sideways is the reply's.
        corner && 'group touch-pan-y [@media(pointer:coarse)]:select-none [-webkit-touch-callout:none]',
        className,
      )}
    >
      <span className="sr-only">{t(mine ? 'ai.you_said' : 'ai.salem_said')}</span>
      {corner}
      <TimeSpaceContext.Provider value={hasTime ? timeWidth : null}>{children}</TimeSpaceContext.Provider>
      {hasTime && (
        <span
          ref={timeRef}
          data-bubble-time=""
          className="absolute bottom-[4px] end-[8px] inline-flex items-center gap-[3px] text-[11px] leading-[15px] text-[var(--sc-muted)] whitespace-nowrap select-none"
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
