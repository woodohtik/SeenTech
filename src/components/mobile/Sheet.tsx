import React, { useEffect, useState } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  children: React.ReactNode;
  /** The sheet's main buttons: fixed under the content, above the safe area. */
  footer?: React.ReactNode;
  /** Shown under the title, before the content scrolls (a shop's status, an order's steps). */
  head?: React.ReactNode;
  className?: string;
}

/** The closing animation is 200ms; the rest is for a slow phone. */
const GONE_AFTER_MS = 400;

/**
 * True once a closed sheet has had its time to slide away. Headless UI (2.2.10) ends a close only when its
 * animation does, and a close that begins while the sheet is still opening can wait for the wrong one: nothing
 * is seen, and a clear layer stays over the page and takes every press (golden 11, 1 January 2027).
 */
function useGone(open: boolean): boolean {
  const [gone, setGone] = useState(!open);
  useEffect(() => {
    if (open) { setGone(false); return; }
    const id = setTimeout(() => setGone(true), GONE_AFTER_MS);
    return () => clearTimeout(id);
  }, [open]);
  return !open && gone;
}

/**
 * seen-mobile-first-task.md, rule 5 (docs/responsive/specs/sheet.md): every window on the phone is a sheet
 * from the bottom -- a handle, its title, the content that scrolls, and its main button fixed under the
 * thumb. The phone's own sheets («+», «المزيد», the filters, a card's actions) are this; the shared Modal
 * follows in phase 3. A tablet upright (640px and over, still the phone's shell) gets a window in the
 * middle, 560px wide, not a sheet the screen's width (the decision of 15 December).
 */
export function Sheet({ open, onClose, title, children, footer, head, className }: SheetProps) {
  const { t, i18n } = useTranslation();
  if (useGone(open)) return null;
  return (
    <Transition show={open} as={React.Fragment}>
      <Dialog as="div" className="relative z-[200]" onClose={onClose} dir={i18n.dir?.() ?? 'rtl'}>
        <Transition.Child as={React.Fragment} enter="ease-out duration-200" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-in duration-150" leaveFrom="opacity-100" leaveTo="opacity-0">
          <div className="fixed inset-0 bg-content/40" aria-hidden="true" />
        </Transition.Child>
        <div className="fixed inset-x-0 bottom-0 flex justify-center sm:inset-0 sm:items-center sm:p-6">
          <Transition.Child
            as={React.Fragment}
            enter="ease-out duration-300 motion-reduce:duration-0" enterFrom="translate-y-full sm:translate-y-0 sm:scale-95 sm:opacity-0" enterTo="translate-y-0 sm:scale-100 sm:opacity-100"
            leave="ease-in duration-200 motion-reduce:duration-0" leaveFrom="translate-y-0 sm:scale-100 sm:opacity-100" leaveTo="translate-y-full sm:translate-y-0 sm:scale-95 sm:opacity-0"
          >
            <Dialog.Panel
              data-sheet
              className={cn('flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-[1.375rem] bg-surface text-start shadow-2xl transition sm:max-h-[min(88dvh,46rem)] sm:max-w-[560px] sm:rounded-[1.375rem] sm:pt-2', className)}
            >
              <div aria-hidden data-sheet-handle className="mx-auto mb-1 mt-2 h-1.5 w-11 shrink-0 rounded-full bg-border sm:hidden" />
              <div className="flex shrink-0 items-center gap-2 pe-2 ps-4 pb-2">
                <Dialog.Title className="min-w-0 flex-1 truncate text-[1.0625rem] font-black text-content">{title}</Dialog.Title>
                <button type="button" onClick={onClose} aria-label={t('common.close')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-content-muted active:bg-surface-muted">
                  <X size={20} aria-hidden />
                </button>
              </div>
              {head && <div className="shrink-0 px-4 pb-2">{head}</div>}
              <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5', footer ? 'pb-3' : 'pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5')}>{children}</div>
              {footer && (
                <div data-sheet-footer className="flex shrink-0 gap-2 border-t border-border px-3.5 pt-2.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5">{footer}</div>
              )}
            </Dialog.Panel>
          </Transition.Child>
        </div>
      </Dialog>
    </Transition>
  );
}

/** A line in a sheet: an icon in its tile, the name; the dangerous ones red, after a rule. */
export function SheetItem({ icon, children, onClick, danger, to, as: As = 'button' }: {
  icon: React.ReactNode; children: React.ReactNode; onClick?: () => void; danger?: boolean; to?: string; as?: 'button' | 'a';
}) {
  return (
    <As
      {...(As === 'a' ? { href: to } : { type: 'button' as const })}
      onClick={onClick}
      className={cn('flex min-h-[3.25rem] w-full items-center gap-3 rounded-xl px-1.5 text-start text-[0.9375rem] font-extrabold active:bg-surface-muted', danger ? 'text-danger' : 'text-content')}
    >
      <span aria-hidden className={cn('grid h-[2.375rem] w-[2.375rem] shrink-0 place-items-center rounded-[0.6875rem]', danger ? 'bg-danger/10 text-danger' : 'bg-brand/10 text-brand')}>{icon}</span>
      <span className="min-w-0 flex-1">{children}</span>
    </As>
  );
}

export const SheetRule = () => <div role="separator" className="my-1.5 h-px bg-border" />;
