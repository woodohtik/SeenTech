import React, { useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase/client';
import { cn } from '../../lib/utils';
import { getFriendlyErrorMessage } from '../../lib/appErrors';
import { logSaaSSecurityEvent } from '../../services/saasSecurityService';
import { isRtlLang } from '../../lib/direction';

/**
 * A platform account signed in with a temporary password replaces it before
 * anything else. Moved as-is from SaaSLayout.tsx
 * (seen-superadmin-audit-2026-12-10-task.md, rule 6: the layout grew); the
 * check that opens it is superadmin/platformSettings.ts.
 */
export default function TempPasswordModal({ onDone }: { onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const isRtl = isRtlLang(i18n.language);
  const { user: currentAuthUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passError, setPassError] = useState<string | null>(null);
  const [passSubmitting, setPassSubmitting] = useState(false);
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showPass1, setShowPass1] = useState(false);
  const [showPass2, setShowPass2] = useState(false);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);

    if (!currentPassword) {
      setPassError(t('saas.current_password_required'));
      return;
    }

    if (newPassword.length < 6) {
      setPassError(t('saas.password_too_short'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setPassError(t('saas.passwords_do_not_match'));
      return;
    }

    setPassSubmitting(true);
    try {
      if (!currentAuthUser?.email) throw new Error("No user logged in");

      // Re-verify the current password. Supabase has no dedicated
      // reauthenticate-without-replacing-the-session primitive (unlike
      // Firebase's reauthenticateWithCredential) — signing in again with the
      // current password is the practical equivalent here, and it's fine to
      // let it replace the session since it's the same user.
      const { data: reauthData, error: reauthErr } = await supabase.auth.signInWithPassword({
        email: currentAuthUser.email,
        password: currentPassword
      });
      if (reauthErr) throw reauthErr;

      const token = reauthData.session?.access_token;

      // Call server endpoint to remove from saas_settings temp_passwords list
      const response = await fetch('/api/saas/complete-temp-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to complete password setup');
      }

      const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
      if (updateErr) throw updateErr;

      onDone();
      // Log security event
      await logSaaSSecurityEvent('saas_password_changed', 'User successfully replaced temporary password');
    } catch (err: any) {
      console.error(err);
      let errorMsg = getFriendlyErrorMessage(err);
      if (err.message === 'Invalid login credentials') {
        errorMsg = t('saas.wrong_current_password');
      }
      setPassError(errorMsg);
    } finally {
      setPassSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" dir={isRtl ? 'rtl' : 'ltr'}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className={cn("w-full max-w-md bg-surface rounded-3xl shadow-2xl overflow-hidden border border-border", isRtl ? "text-right" : "text-left")}
      >
        <div className="p-8 text-center bg-brand/5 border-b border-brand/10">
          <div className="w-16 h-16 bg-brand/10 text-brand rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Lock size={32} />
          </div>
          <h2 className="text-2xl font-black text-content">{t('saas.set_new_password_title')}</h2>
          <p className="text-sm text-content-muted font-medium mt-1 leading-relaxed">
            {t('saas.set_new_password_desc')}
          </p>
        </div>
  
        <form onSubmit={handleUpdatePassword} className="p-8 space-y-6">
          {passError && (
            <div className="p-4 bg-danger border border-danger rounded-2xl flex gap-3 text-danger text-sm font-medium">
              <AlertCircle className="shrink-0" size={20} />
              <span>{passError}</span>
            </div>
          )}
  
          <div className="space-y-2">
            <label className="text-sm font-black text-content block">{t('saas.current_temp_password')} <span className="text-danger">*</span></label>
            <div className="relative">
              <input
                type={showCurrentPass ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="w-full h-12 ps-10 pe-10 rounded-2xl border border-border focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none transition-all font-bold text-content"
                placeholder="••••••••"
              />
              <div className="absolute start-3 top-1/2 -translate-y-1/2 text-content-muted">
                <Lock size={18} />
              </div>
              <button
                type="button"
                onClick={() => setShowCurrentPass(!showCurrentPass)}
                aria-label={showCurrentPass ? t('saas.hide_password') : t('saas.show_password')}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-content-muted hover:text-content"
              >
                {showCurrentPass ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
  
          <div className="space-y-2">
            <label className="text-sm font-black text-content block">{t('saas.new_password')} <span className="text-danger">*</span></label>
            <div className="relative">
              <input
                type={showPass1 ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="w-full h-12 ps-10 pe-10 rounded-2xl border border-border focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none transition-all font-bold text-content"
                placeholder="••••••••"
              />
              <div className="absolute start-3 top-1/2 -translate-y-1/2 text-content-muted">
                <Lock size={18} />
              </div>
              <button
                type="button"
                onClick={() => setShowPass1(!showPass1)}
                aria-label={showPass1 ? t('saas.hide_password') : t('saas.show_password')}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-content-muted hover:text-content"
              >
                {showPass1 ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
  
          <div className="space-y-2">
            <label className="text-sm font-black text-content block">{t('saas.confirm_new_password')} <span className="text-danger">*</span></label>
            <div className="relative">
              <input
                type={showPass2 ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full h-12 ps-10 pe-10 rounded-2xl border border-border focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none transition-all font-bold text-content"
                placeholder="••••••••"
              />
              <div className="absolute start-3 top-1/2 -translate-y-1/2 text-content-muted">
                <Lock size={18} />
              </div>
              <button
                type="button"
                onClick={() => setShowPass2(!showPass2)}
                aria-label={showPass2 ? t('saas.hide_password') : t('saas.show_password')}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-content-muted hover:text-content"
              >
                {showPass2 ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
  
          <button
            type="submit"
            disabled={passSubmitting}
            className="w-full h-12 bg-brand text-white font-bold rounded-2xl hover:bg-brand/95 transition-all flex items-center justify-center gap-2 shadow-lg shadow-brand/10 disabled:opacity-50 cursor-pointer"
          >
            {passSubmitting ? (
              <>
                <Loader2 className="animate-spin" size={20} />
                <span>{t('common.saving')}</span>
              </>
            ) : (
              <span>{t('saas.save_password_and_login')}</span>
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
