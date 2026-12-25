import React, { useId, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { SendHorizontal, Square } from 'lucide-react';
import { cn } from '../../lib/utils';
import { VoiceMicButton } from '../ui/VoiceMicButton';
import { isSpeechRecognitionSupported } from '../../hooks/useSpeechRecognition';

const MAX_LINES = 5;

export interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  isSending: boolean;
  /** Set when today's message limit is reached: typing stops (the list says why). */
  limitMessage?: string | null;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  /** The paperclip, for someone allowed to add items (seen-salem-actions-inventory-task.md, phase 4). */
  attach?: React.ReactNode;
}

const ROUND = 'shrink-0 w-12 h-12 !rounded-full inline-flex items-center justify-center bg-[var(--sc-head)] text-white hover:brightness-110 transition-[filter]';

/**
 * The message box (seen-assistant-salem-chat-task.md, items 1 and 10): a round box, 48px
 * high with 24px corners and 16px text (so an iPhone does not zoom in), and beside it one
 * round 48px button in Seen's colour -- the mic when the box is empty, send once there is
 * text, stop while Salem answers. Typing stays possible while a reply is coming (only
 * sending waits), so the field never loses focus between questions.
 */
export function Composer({ value, onChange, onSend, onStop, isSending, limitMessage, inputRef, attach }: ComposerProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const isLimited = Boolean(limitMessage);
  const hasText = value.trim().length > 0;
  const canSend = !isSending && !isLimited && hasText;

  // Grow with the text, up to five lines; beyond that the box scrolls.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 22;
    el.style.height = `${Math.min(el.scrollHeight, Math.round(lineHeight * MAX_LINES))}px`;
  }, [value, inputRef]);

  const sendButton = (
    <button
      type="button"
      onClick={onSend}
      disabled={!canSend}
      aria-label={t('ai.send')}
      title={t('ai.send')}
      className={cn(ROUND, 'disabled:opacity-50 disabled:pointer-events-none')}
    >
      <SendHorizontal size={22} className="rtl:-scale-x-100" aria-hidden="true" />
    </button>
  );

  return (
    <footer className="shrink-0 pt-[6px] px-[6px] pb-[calc(8px+env(safe-area-inset-bottom))] flex items-end gap-[6px] bg-transparent">
      <div
        data-composer-box=""
        className={cn(
          'flex-1 min-w-0 min-h-12 flex items-center rounded-[24px] px-4 shadow-[var(--sc-shadow)]',
          isLimited ? 'bg-[var(--sc-field)] opacity-70' : 'bg-[var(--sc-field)] focus-within:outline focus-within:outline-2 focus-within:outline-[var(--sc-accent)]'
        )}
      >
        <label htmlFor={inputId} className="sr-only">{t('ai.input_label')}</label>
        <textarea
          id={inputId}
          ref={inputRef}
          rows={1}
          value={value}
          disabled={isLimited}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter adds a line. Not while an IME is composing.
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder={t(isLimited ? 'ai.input_placeholder_limit' : 'ai.input_placeholder')}
          className="flex-1 min-w-0 min-h-0 max-h-[132px] [field-sizing:content] overflow-y-auto !rounded-none resize-none bg-transparent border-0 p-0 py-[13px] text-[16px] leading-[22px] text-[var(--sc-ink)] placeholder:text-[var(--sc-muted)] outline-none focus:ring-0 focus:outline-none disabled:cursor-not-allowed"
        />
        {!isLimited && attach}
      </div>

      {isSending ? (
        <button type="button" onClick={onStop} aria-label={t('ai.stop')} title={t('ai.stop')} className={ROUND}>
          <Square size={18} fill="currentColor" aria-hidden="true" />
        </button>
      ) : hasText || isLimited || !isSpeechRecognitionSupported() ? (
        // Where the browser cannot take dictation, the send button holds the mic's place.
        sendButton
      ) : (
        <VoiceMicButton
          ariaLabel={t('ai.voice')}
          iconSize={22}
          // listening, the shared button turns its icon brand-blue: kept white on the blue circle
          className={cn(ROUND, 'p-0 m-0 !text-white')}
          onResult={(text) => onChange([value, text].filter(Boolean).join(' '))}
        />
      )}
    </footer>
  );
}
