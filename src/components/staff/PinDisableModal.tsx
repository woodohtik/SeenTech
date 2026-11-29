import { motion } from 'motion/react';
import { AlertTriangle } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { StaffMember } from './staffMember';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Staff.tsx. */
interface PinDisableModalProps {
  t: TFunction<"translation", undefined>;
  pinDisableTarget: StaffMember;
  confirmDisablePin: () => Promise<void>;
  pinDisableSubmitting: boolean;
  setPinDisableTarget: React.Dispatch<React.SetStateAction<StaffMember | null>>;
}

export default function PinDisableModal({ t, pinDisableTarget, confirmDisablePin, pinDisableSubmitting, setPinDisableTarget }: PinDisableModalProps) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-surface rounded-3xl shadow-2xl w-full max-w-sm border border-border p-6 space-y-5 text-center"
      >
        <div className="w-14 h-14 mx-auto rounded-full bg-[var(--seen-danger-bg)] text-danger flex items-center justify-center">
          <AlertTriangle size={26} />
        </div>
        <div>
          <h3 className="font-black text-content">{t('settings_page.staff.confirm_disable_pin_title', 'إلغاء رمز الموظف؟')}</h3>
          <p className="text-sm text-content-muted font-bold mt-1.5 leading-relaxed">
            {t('settings_page.staff.confirm_disable_pin_desc', { name: pinDisableTarget.name })}
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={confirmDisablePin}
            disabled={pinDisableSubmitting}
            className="flex-1 bg-danger text-white py-3 rounded-2xl font-black text-sm hover:bg-danger/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {pinDisableSubmitting ? (
              <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              t('settings_page.staff.confirm_disable_pin_confirm', 'إلغاء الرمز')
            )}
          </button>
          <button
            onClick={() => setPinDisableTarget(null)}
            className="px-5 py-3 bg-surface-muted text-content-muted rounded-2xl font-black text-sm hover:bg-surface-muted/70 transition-all"
          >
            {t('common.cancel')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
