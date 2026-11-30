import React from 'react';
import { X, Keyboard } from 'lucide-react';
import { Transition, Dialog } from '@headlessui/react';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/POS.tsx. */
interface ShortcutsHelpModalProps {
  isShortcutsModalOpen: boolean;
  setIsShortcutsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
}

export default function ShortcutsHelpModal({ isShortcutsModalOpen, setIsShortcutsModalOpen, isRtl, t }: ShortcutsHelpModalProps) {
  return (
    <Transition appear show={isShortcutsModalOpen} as={React.Fragment}>
      <Dialog as="div" className="relative z-[150] flex items-end main-640:items-center justify-center" onClose={() => setIsShortcutsModalOpen(false)}>
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" onClick={() => setIsShortcutsModalOpen(false)} />
        <div className="fixed inset-0 overflow-y-auto flex items-end main-640:items-center justify-center p-0 main-640:p-4">
          <Dialog.Panel className="w-full max-w-lg bg-surface p-6 rounded-t-3xl main-640:rounded-3xl shadow-2xl border border-border text-right" dir={isRtl ? 'rtl' : 'ltr'}>
            <div className="flex justify-between items-center mb-6 border-b border-border pb-4">
              <Dialog.Title className="text-xl font-black text-content flex items-center gap-2">
                <Keyboard size={20} />
                <span>{t('pos.keyboard_shortcuts_title')}</span>
              </Dialog.Title>
              <button onClick={() => setIsShortcutsModalOpen(false)} aria-label={t('common.close')} className="p-2 hover:bg-surface-muted rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>
    
            <div className="space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
              <p className="text-sm text-content-muted font-bold mb-4">
                {t('pos.keyboard_shortcuts_desc')}
              </p>
    
              <div className="grid grid-cols-1 gap-2">
                {[
                  { keys: ['F1', 'Ctrl + /'], label: t('pos.shortcut_toggle_help') },
                  { keys: ['F3', 'Ctrl + F'], label: t('pos.shortcut_focus_search') },
                  { keys: ['F8', 'Ctrl + Enter'], label: t('pos.shortcut_open_payment') },
                  { keys: ['F9'], label: t('pos.shortcut_confirm_payment') },
                  { keys: ['Ctrl + 1'], label: t('pos.shortcut_cash_payment') },
                  { keys: ['Ctrl + 2'], label: t('pos.shortcut_card_payment') },
                  { keys: ['Ctrl + P'], label: t('pos.shortcut_quick_print') },
                  { keys: ['F2', 'Esc'], label: t('pos.shortcut_close_invoice_new') },
                  { keys: ['F7', 'Ctrl + Shift + A'], label: t('pos.shortcut_open_custom_thobe') },
                  { keys: ['F4'], label: t('pos.shortcut_clear_cart') },
                ].map((shortcut, idx) => (
                  <div key={idx} className="flex justify-between items-center p-3 bg-surface-muted rounded-xl border border-border/50 hover:bg-brand/5 transition-all">
                    <span className="text-sm font-bold text-content">{shortcut.label}</span>
                    <div className="flex gap-1.5" dir="ltr">
                      {shortcut.keys.map((key, kIdx) => (
                        <React.Fragment key={kIdx}>
                          {kIdx > 0 && <span className="text-content-muted self-center font-bold text-sm">+</span>}
                          <kbd className="px-2 py-1 bg-surface dark:bg-content border border-border rounded-lg shadow-sm font-mono text-sm font-black text-brand">
                            {key}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
    
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setIsShortcutsModalOpen(false)}
                className="px-6 py-2.5 bg-brand text-white font-bold rounded-xl hover:bg-brand/90 transition-all text-sm shadow-md"
              >
                {t('common.got_it_close')}
              </button>
            </div>
          </Dialog.Panel>
        </div>
      </Dialog>
    </Transition>
  );
}
