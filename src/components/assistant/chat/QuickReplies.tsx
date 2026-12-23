import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';

export interface QuickReply {
  key: string;
  label: string;
  onClick: () => void;
}

/**
 * Small buttons in the conversation (items 7 and 9):
 *   chips    the suggestions under Salem's welcome and after a reply -- each press sends its words
 *   buttons  full-width buttons right under Salem's bubble, like the chat apps' interactive replies
 */
export function QuickReplies({ items, variant, label }: { items: QuickReply[]; variant: 'chips' | 'buttons'; label?: string }) {
  if (items.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={label}
      data-quick-replies={variant}
      className={cn(
        'self-start',
        variant === 'chips' ? 'mt-[6px] flex flex-wrap gap-[6px] max-w-[90%]' : 'mt-[2px] flex flex-col gap-[2px] w-[min(80%,320px)]',
      )}
    >
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={item.onClick}
          className={cn(
            'text-[var(--sc-link)] bg-[var(--sc-chip)] shadow-[var(--sc-shadow)] hover:brightness-95',
            variant === 'chips'
              ? 'min-h-9 !rounded-full border border-[var(--sc-line)] px-3 py-1.5 text-sm leading-[18px]'
              : 'min-h-11 w-full !rounded-[7.5px] px-3 py-2 text-[14px] leading-[20px]',
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

/**
 * «وريني وين» under Salem's bubble (item 9): the guidedTour tool's offer. «وريني وين» starts
 * the same targeted tour as before; «لا، تمام» puts it away. A tour started in words (action
 * "start") only says it is starting.
 */
export function TourReplies({ topic, action, onStartTour }: { topic: string; action: string; onStartTour: (topic: string) => void }) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<'pending' | 'accepted' | 'dismissed'>('pending');
  if (choice === 'dismissed') return null;
  if (action === 'start' || choice === 'accepted') {
    return (
      <p role="status" className="self-start m-0 mt-[2px] text-sm leading-[18px] text-[var(--sc-muted)] px-1">
        {t('ai.guided_tour_starting')}
      </p>
    );
  }
  return (
    <QuickReplies
      variant="buttons"
      label={t('ai.guided_tour_question')}
      items={[
        { key: 'yes', label: t('ai.guided_tour_yes'), onClick: () => { setChoice('accepted'); onStartTour(topic); } },
        { key: 'no', label: t('ai.guided_tour_no'), onClick: () => setChoice('dismissed') },
      ]}
    />
  );
}
