/**
 * Your message in the chat: the bubble on the inline end, with the quote it replies to at the top
 * (seen-salem-chat-round2-task.md, item 3) and the menu and swipe (item 4).
 */
import React from 'react';
import { cn } from '../../../lib/utils';
import type { ChatMessage } from '../types';
import { AttachmentChip } from '../inventory/InventoryActionCard';
import { Bubble, TimeSpace } from './Bubble';
import { QuoteInBubble } from './ReplyBar';
import { useMessageActions, type ReplyTarget } from './useMessageActions';
import { Highlighted } from './Highlighted';

export function UserMessage({ message, index, first, time, read, entering, scrollRef, onReply, onJump, highlight }: {
  message: ChatMessage;
  index: number;
  first: boolean;
  time?: string;
  read: boolean;
  entering?: boolean;
  scrollRef?: React.Ref<HTMLDivElement>;
  onReply?: (target: ReplyTarget) => void;
  onJump?: () => void;
  highlight?: string;
}) {
  const menu = useMessageActions({ enabled: true, side: 'me', text: () => (message.attachment ? message.attachment.name : message.content), onReply });
  const setRef = (el: HTMLDivElement | null) => {
    menu.bubbleRef.current = el;
    if (typeof scrollRef === 'function') scrollRef(el);
    else if (scrollRef) (scrollRef as React.RefObject<HTMLDivElement | null>).current = el;
  };
  return (
    <Bubble
      ref={setRef}
      from="me"
      first={first}
      time={time}
      ticks={read ? 'read' : 'sent'}
      data-msg-index={index}
      className={cn('whitespace-pre-wrap scroll-mt-5', entering && 'sc-enter')}
      corner={menu.corner}
      {...menu.bubbleProps}
    >
      {menu.menu}
      {message.quote && <QuoteInBubble quote={message.quote} onJump={onJump} />}
      {/* A file is not text: no room on its line, the bubble keeps 18px under it (Bubble.tsx). */}
      {message.photo ? (
        // Your photo for the item being added (seen-salem-employee-task.md, phase 2): the time sits under it.
        <img src={message.photo} alt={message.content} className="block rounded-[5px] max-w-[230px] max-h-[260px] mb-[17px] object-cover" />
      ) : message.attachment ? <AttachmentChip attachment={message.attachment} /> : <><Highlighted text={message.content} query={highlight} /><TimeSpace /></>}
    </Bubble>
  );
}
