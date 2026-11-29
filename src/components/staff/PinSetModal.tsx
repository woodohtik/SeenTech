import { motion } from 'motion/react';
import { X, Key } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { StaffMember } from './staffMember';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Staff.tsx. */
interface PinSetModalProps {
  t: TFunction<"translation", undefined>;
  pinModalTarget: StaffMember;
  setPinModalTarget: React.Dispatch<React.SetStateAction<StaffMember | null>>;
  pinModalValue: string;
  setPinModalValue: React.Dispatch<React.SetStateAction<string>>;
  setPinModalError: React.Dispatch<React.SetStateAction<string | null>>;
  confirmActivatePin: () => Promise<void>;
  pinModalError: string | null;
  pinModalSubmitting: boolean;
}

export default function PinSetModal({ t, pinModalTarget, setPinModalTarget, pinModalValue, setPinModalValue, setPinModalError, confirmActivatePin, pinModalError, pinModalSubmitting }: PinSetModalProps) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-surface rounded-3xl shadow-2xl w-full max-w-sm border border-border p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand/10 text-brand rounded-2xl">
              <Key size={20} />
            </div>
            <div>
              <h3 className="font-black text-content">{t('settings_page.staff.activate_pin_title', 'تفعيل رمز الموظف')}</h3>
              <p className="text-sm text-content-muted font-bold">{pinModalTarget.name}</p>
            </div>
          </div>
          <button
            onClick={() => setPinModalTarget(null)}
            className="p-2 hover:bg-surface-muted rounded-full text-content-muted transition-colors"
            aria-label={t('common.close')}
          >
            <X size={18} />
          </button>
        </div>
    
        <div className="space-y-1.5">
          <label className="text-sm font-black text-content-muted uppercase px-1">
            {t('settings_page.staff.pin_code_label', 'رمز الدخول (4 أرقام)')}
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pinModalValue}
            onChange={(e) => {
              setPinModalValue(e.target.value.replace(/\D/g, '').slice(0, 4));
              setPinModalError(null);
            }}
            onKeyDown={(e) => { if (e.key === 'Enter') confirmActivatePin(); }}
            placeholder="••••"
            dir="ltr"
            className="w-full px-4 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-black text-2xl text-center tracking-[0.5em] text-content"
          />
          {pinModalError && (
            <p className="text-sm font-bold text-danger px-1">{pinModalError}</p>
          )}
        </div>
    
        <div className="flex gap-3">
          <button
            onClick={confirmActivatePin}
            disabled={pinModalSubmitting || pinModalValue.length !== 4}
            className="flex-1 bg-brand text-white py-3 rounded-2xl font-black text-sm hover:bg-brand/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {pinModalSubmitting ? (
              <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              t('settings_page.staff.activate_pin_confirm', 'تفعيل الرمز')
            )}
          </button>
          <button
            onClick={() => setPinModalTarget(null)}
            className="px-5 py-3 bg-surface-muted text-content-muted rounded-2xl font-black text-sm hover:bg-surface-muted/70 transition-all"
          >
            {t('common.cancel')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
