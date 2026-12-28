import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, FileSpreadsheet, Image, Plus, SendHorizontal, Square, Sticker } from 'lucide-react';
import { cn } from '../../lib/utils';
import { VoiceMicButton } from '../ui/VoiceMicButton';
import { isSpeechRecognitionSupported } from '../../hooks/useSpeechRecognition';
import { ChatMenu } from './chat/BubbleMenu';

const MAX_LINES = 5;

/** The sticker's 8 (seen-salem-employee-task.md, phase 2, item 4). Yours only: Salem writes none. */
export const SALEM_EMOJI = ['👍', '🙏', '👌', '😂', '❤️', '👏', '😅', '🌹'];

export type AttachKind = 'sheet' | 'photo' | 'camera';

export interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop: () => void;
  isSending: boolean;
  /** Set when today's message limit is reached: typing stops (the list says why). */
  limitMessage?: string | null;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  /** «ملف إكسل» under the plus: someone allowed to add items. */
  canSheet?: boolean;
  /** «صورة» under the plus, and the camera: a photo for the item being added. */
  canPhoto?: boolean;
  onAttach?: (kind: AttachKind) => void;
  /** A file is being read: the plus and the camera wait. */
  attachBusy?: boolean;
  /** The text's direction (the page's); the buttons keep their places in every language. */
  textDir?: 'rtl' | 'ltr';
}

const ROUND = 'shrink-0 w-12 h-12 !rounded-full inline-flex items-center justify-center';
const SIDE = cn(ROUND, 'bg-[var(--sc-field)] text-[var(--sc-ink)] shadow-[var(--sc-shadow)] hover:brightness-[.97] disabled:opacity-50');
const GREEN = cn(ROUND, 'bg-[var(--sc-mic)] text-white hover:brightness-110 transition-[filter]');

/**
 * The message box (seen-salem-employee-task.md, phase 2), like the founder's picture. From the left, in
 * every language: «+» in a circle (a spreadsheet or a photo), the box with the sticker at its end, the
 * camera in a circle, and the green mic -- send once there is text (the camera goes), stop while Salem
 * answers. No words inside the box; it has its name for a screen reader. Typing stays possible while a
 * reply is coming (only sending waits), so the field never loses focus between questions.
 */
export function Composer(props: ComposerProps) {
  const { value, onChange, onSend, onStop, isSending, limitMessage, inputRef, canSheet, canPhoto, onAttach, attachBusy, textDir = 'rtl' } = props;
  const { t } = useTranslation();
  const inputId = useId();
  const [plusOpen, setPlusOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const plusRef = useRef<HTMLButtonElement>(null);
  const isLimited = Boolean(limitMessage);
  const hasText = value.trim().length > 0;
  const canSend = !isSending && !isLimited && hasText;
  const plusItems = [
    ...(canSheet ? [{ key: 'sheet', label: t('ai.attach_sheet'), icon: <FileSpreadsheet size={19} aria-hidden="true" />, onSelect: () => onAttach?.('sheet') }] : []),
    ...(canPhoto ? [{ key: 'photo', label: t('ai.attach_photo'), icon: <Image size={19} aria-hidden="true" />, onSelect: () => onAttach?.('photo') }] : []),
  ];
  const showPlus = !isLimited && plusItems.length > 0;

  // Grow with the text, up to five lines; beyond that the box scrolls.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 22;
    el.style.height = `${Math.min(el.scrollHeight, Math.round(lineHeight * MAX_LINES))}px`;
  }, [value, inputRef]);

  const addEmoji = (e: string) => { onChange(value + e); inputRef.current?.focus(); };

  let action: React.ReactNode;
  if (isSending) {
    action = (
      <button type="button" onClick={onStop} aria-label={t('ai.stop')} title={t('ai.stop')} className={GREEN}>
        <Square size={18} fill="currentColor" aria-hidden="true" />
      </button>
    );
  } else if (hasText || isLimited || !isSpeechRecognitionSupported()) {
    // Where the browser cannot take dictation, send holds the mic's place.
    action = (
      <button type="button" onClick={onSend} disabled={!canSend} aria-label={t('ai.send')} title={t('ai.send')} className={cn(GREEN, 'disabled:opacity-50 disabled:pointer-events-none')}>
        <SendHorizontal size={22} className={cn(textDir === 'rtl' && '-scale-x-100')} aria-hidden="true" />
      </button>
    );
  } else {
    action = (
      <VoiceMicButton
        ariaLabel={t('ai.voice')}
        iconSize={22}
        // listening, the shared button turns its icon brand-blue: kept white on the green circle
        className={cn(GREEN, 'p-0 m-0 !text-white')}
        onResult={(text) => onChange([value, text].filter(Boolean).join(' '))}
      />
    );
  }

  return (
    <footer className="relative shrink-0 pt-[6px] px-[6px] pb-[calc(8px+env(safe-area-inset-bottom))] bg-transparent">
      {emojiOpen && !isLimited && (
        <div role="group" aria-label={t('ai.emoji')} data-emoji-panel="" className="grid grid-cols-8 mb-[6px] p-[6px] rounded-2xl bg-[var(--sc-field)] shadow-[var(--sc-shadow)]">
          {SALEM_EMOJI.map((e) => (
            <button key={e} type="button" onClick={() => addEmoji(e)} className="min-h-11 text-2xl !rounded-xl hover:bg-[var(--sc-hover)]">{e}</button>
          ))}
        </div>
      )}
      <div dir="ltr" data-composer-row="" className="flex items-end gap-2">
        {showPlus && (
          <span className="relative shrink-0">
            <button
              ref={plusRef}
              type="button"
              onClick={() => setPlusOpen((v) => !v)}
              disabled={attachBusy}
              aria-label={t('ai.attach')}
              aria-haspopup="menu"
              aria-expanded={plusOpen}
              title={t('ai.attach')}
              className={SIDE}
            >
              <Plus size={26} strokeWidth={1.8} aria-hidden="true" />
            </button>
            {plusOpen && (
              <ChatMenu label={t('ai.attach')} items={plusItems} onClose={() => setPlusOpen(false)} returnFocus={plusRef} className="bottom-full mb-2 left-0 w-48" />
            )}
          </span>
        )}
        <div
          data-composer-box=""
          className={cn(
            'flex-1 min-w-0 min-h-12 flex items-center rounded-[24px] ps-4 pe-[2px] bg-[var(--sc-field)] shadow-[var(--sc-shadow)]',
            isLimited ? 'opacity-70' : 'focus-within:outline focus-within:outline-2 focus-within:outline-[var(--sc-mic)]'
          )}
        >
          <textarea
            id={inputId}
            ref={inputRef}
            rows={1}
            dir={textDir}
            value={value}
            disabled={isLimited}
            aria-label={t('ai.input_label')}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              // Enter sends; Shift+Enter adds a line. Not while an IME is composing.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) onSend();
              }
            }}
            className="flex-1 min-w-0 min-h-0 max-h-[132px] [field-sizing:content] overflow-y-auto !rounded-none resize-none bg-transparent border-0 p-0 py-[13px] text-[16px] leading-[22px] text-[var(--sc-ink)] caret-[var(--sc-mic)] outline-none focus:ring-0 focus:outline-none disabled:cursor-not-allowed"
          />
          <button
            type="button"
            onClick={() => setEmojiOpen((v) => !v)}
            disabled={isLimited}
            aria-label={t('ai.emoji')}
            aria-expanded={emojiOpen}
            title={t('ai.emoji')}
            className="shrink-0 w-11 h-11 inline-flex items-center justify-center !rounded-full text-[var(--sc-muted)] hover:text-[var(--sc-ink)] disabled:opacity-50"
          >
            <Sticker size={23} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
        {canPhoto && !hasText && !isLimited && (
          <button type="button" onClick={() => onAttach?.('camera')} disabled={attachBusy} aria-label={t('ai.camera')} title={t('ai.camera')} className={SIDE}>
            <Camera size={24} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        {action}
      </div>
    </footer>
  );
}
