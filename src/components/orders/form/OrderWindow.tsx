import React, { useId } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { isRtlLang } from '../../../lib/direction';
import { DialogFrame } from '../../ui/DialogFrame';

/**
 * A small window of the new order (seen-quick-start-and-no-scroll-order-task.md,
 * phase 3): what has no place on a page that never scrolls -- the notes, the
 * photos, a piece's details, its fabric by hand. Everything typed in it is the
 * order's own, kept as it is typed, so «تم», ×, Esc and a tap outside all just
 * close it. On a phone it comes up from the bottom, its content scrolling
 * inside.
 *
 * It is the shared frame (ui/DialogFrame): on <body>, outside the order's
 * <form>, so Enter in one of its fields does not save the order.
 *
 * `keepMounted`: its content stays alive while it is closed (a photo still
 * uploading must not be dropped by closing the window).
 */
export function OrderWindow({ open, onClose, title, children, keepMounted, wide, name }: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  keepMounted?: boolean;
  wide?: boolean;
  /** For tests and the guard: data-order-window, on the window's content. */
  name?: string;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  if (!open && !keepMounted) return null;
  return (
    <DialogFrame
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      closeOnOutside
      dir={isRtlLang(i18n.language) ? 'rtl' : 'ltr'}
      overlayClassName="flex items-end justify-center min-[700px]:items-center min-[700px]:p-4"
      panelClassName={cn('flex max-h-[90dvh] w-full flex-col rounded-t-2xl bg-surface text-start shadow-xl min-[700px]:rounded-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 id={titleId} className="m-0 min-w-0 truncate text-lg font-extrabold text-content">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t('common.close')}
          className="grid size-11 shrink-0 place-items-center rounded-xl text-content-muted hover:bg-surface-muted hover:text-content">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div data-order-window={name} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">{children}</div>
      <div className="flex shrink-0 justify-end border-t border-border px-4 py-3">
        <button type="button" onClick={onClose} className="min-h-12 rounded-xl bg-brand px-8 text-base font-bold text-white hover:bg-brand/90">
          {t('orders.fit.done')}
        </button>
      </div>
    </DialogFrame>
  );
}

export default OrderWindow;
