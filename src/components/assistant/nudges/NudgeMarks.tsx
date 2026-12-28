import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';

/**
 * On Salem's picture (seen-salem-employee-task.md, phase 4, founder question 1): the green count of his messages
 * not yet seen, and the first one for 7 seconds beside it. Pressing the preview opens the chat; nothing else does.
 */
export function NudgeCount({ count, className }: { count: number; className?: string }) {
  const { t } = useTranslation();
  if (count <= 0) return null;
  return (
    <span
      data-nudge-count=""
      className={cn('pointer-events-none absolute -top-1 -end-1 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-white bg-[#1DAA61] px-1 text-sm font-bold leading-none text-white', className)}
    >
      <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
      <span className="sr-only">{`${t('ai.nudges.unread')} ${count}`}</span>
    </span>
  );
}

/** The message as plain text: a link's words without its address. */
export const previewText = (body: string) => body.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '').trim();

export function NudgePreview({ text, onOpen, className }: { text: string | null; onOpen: (() => void) | null; className?: string }) {
  const { t } = useTranslation();
  if (!text || !onOpen) return null;
  return (
    <button
      type="button"
      data-nudge-preview=""
      onClick={onOpen}
      className={cn('max-w-[260px] rounded-2xl rounded-ee-md bg-white px-3.5 py-2.5 text-start text-sm leading-relaxed text-[#111B21] shadow-[0_6px_18px_rgba(14,42,66,.22)] ring-1 ring-black/5 dark:bg-[#202C33] dark:text-[#E9EDEF]', className)}
    >
      <span className="sr-only">{`${t('ai.nudges.open')}، `}</span>
      <span className="line-clamp-3" dir="auto">{previewText(text)}</span>
    </button>
  );
}
