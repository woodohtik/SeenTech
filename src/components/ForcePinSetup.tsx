import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, Shield, AlertCircle, CheckCircle2, ArrowLeft, Loader2, Eye, EyeOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase/client';
import { hashPin } from '../services/staffService';
import { cn } from '../lib/utils';
import { AuditLog } from '../types';
import { logEmployeeAction } from '../services/employeeAuditService';
import { useAuth } from '../contexts/AuthContext';
import { useDirection } from '../lib/direction';
import { explainOr } from '../lib/userFacingError';

interface ForcePinSetupProps {
  tenantId: string;
  onSuccess: () => void;
}

export default function ForcePinSetup({ tenantId, onSuccess }: ForcePinSetupProps) {
  const { t, dir } = useDirection();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [enablePin, setEnablePin] = useState(true);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const validatePin = () => {
    if (!enablePin) return true;
    if (pin.length !== 4) {
      setError(t('staff.force_pin.pin_must_be_4_digits'));
      return false;
    }
    if (pin !== confirmPin) {
      setError(t('staff.force_pin.pins_do_not_match'));
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validatePin()) return;
    if (!tenantId || tenantId === 'null') {
      setError(t('staff.force_pin.invalid_tenant_id'));
      return;
    }

    setLoading(true);
    try {
      const hashedPin = enablePin ? await hashPin(pin) : null;
      
      const { data: tenantData, error: tenantError } = await supabase
        .from('tenants')
        .select('*')
        .eq('id', tenantId)
        .single();
      
      if (tenantError) throw tenantError;

      if (!currentUser) throw new Error("No authenticated user found");

      // Check if this user already has a staff record
      const { data: existingStaff, error: existingStaffError } = await supabase
        .from('staff')
        .select('id, role')
        .eq('uid', currentUser.id)
        .maybeSingle();

      if (existingStaffError) throw existingStaffError;

      let staffData;
      let usedRole = 'cashier';
      
      if (existingStaff) {
        usedRole = existingStaff.role;
        // Update existing record
        const { data: updatedStaff, error: updateError } = await supabase
          .from('staff')
          .update({
            pin_hash: hashedPin,
            must_change_pin: false,
            updated_at: new Date().toISOString()
          })
          .eq('id', existingStaff.id)
          .select('id, name')
          .single();
        
        if (updateError) throw updateError;
        staffData = updatedStaff;
      } else {
        // "First user of a tenant becomes owner" used to be a client-side
        // SELECT count(*) check followed by a separate .insert() -- two
        // round trips with nothing atomic tying them together, and the RLS
        // policy on staff only checked uid = app_current_uid(), so any
        // authenticated user could insert role:'owner' for ANY tenant_id
        // directly, regardless of whether that tenant already had staff.
        // bootstrap_tenant_owner() does the "tenant has zero staff" check
        // and the insert in one atomic SECURITY DEFINER call; the raw
        // INSERT policy now rejects role IN ('owner','admin') outright, so
        // this RPC is the only path to becoming the first owner.
        const { error: bootstrapError } = await supabase.rpc('bootstrap_tenant_owner', { p_tenant_id: tenantId });

        if (!bootstrapError) {
          usedRole = 'owner';
          const { data: ownerStaff, error: pinUpdateError } = await supabase
            .from('staff')
            .update({ pin_hash: hashedPin, must_change_pin: false })
            .eq('uid', currentUser.id)
            .eq('tenant_id', tenantId)
            .select('id, name')
            .single();
          if (pinUpdateError) throw pinUpdateError;
          staffData = ownerStaff;
        } else {
          // Not the first user for this tenant (or the RPC rejected it for
          // another reason) -- fall back to a normal self-registering
          // cashier row, still gated by the updated INSERT policy.
          usedRole = 'cashier';
          const { data: newStaff, error: insertError } = await supabase
            .from('staff')
            .insert({
              uid: currentUser.id,
              name: currentUser.user_metadata?.full_name || tenantData?.name || 'موظف جديد',
              email: currentUser.email || tenantData?.owner_email || '',
              phone: currentUser.phone || tenantData?.phone || '',
              role: 'cashier',
              status: 'active',
              pin_hash: hashedPin,
              must_change_pin: false,
              tenant_id: tenantId,
              created_at: new Date().toISOString()
            })
            .select('id, name')
            .single();

          if (insertError) throw insertError;
          staffData = newStaff;
        }
      }

      setSuccess(true);
      
      const is_onboarding_complete = tenantData?.status === 'active';

      // Update global auth state to reflect new role immediately
      if ((window as any).refreshAuthData) {
        (window as any).refreshAuthData();
      }

      // Log in background
      if (staffData) {
        logEmployeeAction(
          tenantId,
          staffData.id,
          staffData.name,
          'security',
          enablePin 
            ? `تم إكمال إعداد الرمز السري (${usedRole === 'owner' ? 'المالك' : 'موظف'}) بنجاح`
            : `تم تخطي إعداد رمز الدخول للموظفين وتعطيله`
        ).catch(() => {});
      }

      // Explicitly trigger parent update and routing based on onboarding completion status
      setTimeout(() => {
        onSuccess();
        if (is_onboarding_complete) {
          navigate('/dashboard');
        } else {
          navigate('/onboarding');
        }
      }, 1500);
    } catch (err) {
      console.error('Error setting initial PIN:', err);
      let errMessage = t('staff.force_pin.unknown_error');
      if (err instanceof Error) {
        errMessage = err.message;
      } else if (typeof err === 'string') {
        errMessage = err;
      } else if (err && typeof err === 'object') {
        try {
          errMessage = JSON.stringify(err);
        } catch (stringificationError) {
          errMessage = (err as any).message || (err as any).name || String(err);
        }
      } else {
        errMessage = String(err);
      }
      // The detail stays in the log; the person gets one of our sentences.
      console.warn('[ForcePinSetup]', errMessage);
      setError(explainOr(err, t('errors.user.unknown.title')));
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 font-sans" dir={dir}>
      <motion.div role="dialog" aria-modal="true" aria-labelledby="force-pin-title"
        initial={{ opacity: 0, y: 15, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-md bg-surface rounded-2xl shadow-xl border border-border overflow-hidden"
      >
        {/* Header - More elegant and integrated */}
        <div className="bg-gradient-to-br from-brand to-brand/80 px-6 py-8 text-white text-center relative overflow-hidden">
          <div className="absolute top-0 end-0 w-24 h-24 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/2 rtl:-translate-x-1/2 blur-xl" />
          <div className="relative z-10 space-y-3">
            <div className="w-14 h-14 bg-white/10 backdrop-blur-md rounded-2xl flex items-center justify-center mx-auto border border-white/20 shadow-md">
              <Shield size={28} className="text-white" />
            </div>
            <div>
              <h1 id="force-pin-title" className="text-xl font-bold">{t('staff.force_pin.title')}</h1>
              <p className="text-sm text-white/80 mt-1">{t('staff.force_pin.subtitle')}</p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6">
          <AnimatePresence mode="wait">
            {success ? (
              <motion.div 
                key="success"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-6 space-y-4"
              >
                <div className="w-16 h-16 bg-[var(--seen-success-bg)] text-success rounded-full flex items-center justify-center mx-auto border border-success/20">
                  <CheckCircle2 size={36} />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-content">{t('staff.force_pin.success_title')}</h2>
                  <p className="text-sm text-content-muted mt-1">{t('staff.force_pin.success_desc')}</p>
                </div>
              </motion.div>
            ) : (
              <motion.form 
                key="form"
                onSubmit={handleSubmit}
                className="space-y-5"
              >
                {/* Enable PIN Toggle option - beautiful card layout */}
                <div className="bg-surface-muted/50 rounded-xl p-4 border border-border flex items-center justify-between">
                  <div className="space-y-0.5">
                    <label htmlFor="enable_pin_toggle" className="text-sm font-bold text-content cursor-pointer">{t('staff.force_pin.enable_toggle')}</label>
                    <p className="text-sm text-content-muted">{t('staff.force_pin.enable_toggle_desc')}</p>
                  </div>
                  <button
                    id="enable_pin_toggle"
                    type="button"
                    role="switch"
                    aria-checked={enablePin}
                    onClick={() => {
                      setEnablePin(!enablePin);
                      setError(null);
                    }}
                    className={cn(
                      "relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                      enablePin ? "bg-brand" : "bg-border"
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                        enablePin ? "translate-x-5 rtl:-translate-x-5" : "translate-x-0"
                      )}
                    />
                  </button>
                </div>

                {/* Input Fields Container with comfortable sizing */}
                {enablePin && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-4 overflow-hidden"
                  >
                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center px-1">
                        <label htmlFor="force_pin_new" className="text-sm font-bold text-content-muted flex items-center gap-1.5">
                          <Lock size={14} className="text-brand" />
                          {t('staff.force_pin.new_pin_label')}
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowPin(!showPin)}
                          aria-label={showPin ? t('common.hide') : t('common.show')}
                          className="text-sm text-content-muted hover:text-brand transition-colors flex items-center gap-1"
                        >
                          {showPin ? <EyeOff size={13} /> : <Eye size={13} />}
                          <span>{showPin ? t('common.hide') : t('common.show')}</span>
                        </button>
                      </div>
                      <input
                        id="force_pin_new"
                        type={showPin ? "text" : "password"}
                        maxLength={4}
                        pattern="\d*"
                        inputMode="numeric"
                        value={pin}
                        onChange={(e) => {
                          setPin(e.target.value.replace(/\D/g, ''));
                          setError(null);
                        }}
                        aria-describedby={error ? 'force_pin_error' : undefined}
                        aria-invalid={!!error}
                        className={cn(
                          "w-full bg-surface-muted border border-border rounded-xl p-3 text-center text-xl font-bold tracking-[0.5em] outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand focus:bg-surface text-content",
                          error && "border-danger bg-danger/5"
                        )}
                        placeholder="••••"
                        autoFocus
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="force_pin_confirm" className="text-sm font-bold text-content-muted ms-1 flex items-center gap-1.5">
                        <CheckCircle2 size={14} className="text-brand" />
                        {t('staff.force_pin.confirm_pin_label')}
                      </label>
                      <input
                        id="force_pin_confirm"
                        type={showPin ? "text" : "password"}
                        maxLength={4}
                        pattern="\d*"
                        inputMode="numeric"
                        value={confirmPin}
                        onChange={(e) => {
                          setConfirmPin(e.target.value.replace(/\D/g, ''));
                          setError(null);
                        }}
                        aria-describedby={error ? 'force_pin_error' : undefined}
                        aria-invalid={!!error}
                        className={cn(
                          "w-full bg-surface-muted border border-border rounded-xl p-3 text-center text-xl font-bold tracking-[0.5em] outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand focus:bg-surface text-content",
                          error && "border-danger bg-danger/5"
                        )}
                        placeholder="••••"
                      />
                    </div>
                  </motion.div>
                )}

                {/* Error Banner */}
                {error && (
                  <motion.div
                    id="force_pin_error"
                    role="alert"
                    aria-live="polite"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-2.5 text-danger text-sm font-semibold bg-[var(--seen-danger-bg)] p-3 rounded-xl border border-danger/20"
                  >
                    <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
                    <span>{error}</span>
                  </motion.div>
                )}

                {/* Action Button */}
                <button
                  type="submit"
                  disabled={loading || (enablePin && (pin.length !== 4 || confirmPin.length !== 4))}
                  className="w-full bg-brand text-white py-3 px-4 rounded-xl font-bold text-sm hover:bg-brand/90 shadow-md transition-all active:scale-98 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : <Shield size={16} />}
                  <span>{enablePin ? t('staff.force_pin.save_and_enable') : t('staff.force_pin.continue_without_pin')}</span>
                </button>

                <p className="text-center text-sm text-content-muted leading-relaxed px-2">
                  {enablePin
                    ? t('staff.force_pin.note_enabled')
                    : t('staff.force_pin.note_disabled')}
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
