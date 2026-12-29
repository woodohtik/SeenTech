import { motion } from 'motion/react';
import { Shield, User, Mail, Smartphone, X } from 'lucide-react';
import { Icon } from '../ui/Icon';
import { Controller } from 'react-hook-form';
import { SmartSelect } from '../ui/SmartSelect';
import { cn } from '../../lib/utils';
import type { TFunction } from 'i18next';
import type { Control, FieldErrors, UseFormHandleSubmit, UseFormRegister } from 'react-hook-form';
import type { Branch, Role } from '../../types';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Staff.tsx. */
interface StaffFormModalProps {
  setIsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  t: TFunction<"translation", undefined>;
  handleSubmit: UseFormHandleSubmit<{ name: string; email: string; role: string; branchId: string; status: "active" | "inactive"; phone?: string | undefined; pin?: string | undefined; enablePin?: boolean | undefined; isTest?: boolean | undefined; }, { name: string; email: string; role: string; branchId: string; status: "active" | "inactive"; enablePin: boolean; isTest: boolean; phone?: string | undefined; pin?: string | undefined; }>;
  onSubmit: (data: any) => Promise<void>;
  onInvalid: (errors: any) => void;
  register: UseFormRegister<{ name: string; email: string; role: string; branchId: string; status: "active" | "inactive"; phone?: string | undefined; pin?: string | undefined; enablePin?: boolean | undefined; isTest?: boolean | undefined; }>;
  errors: FieldErrors<{ name: string; email: string; role: string; branchId: string; status: "active" | "inactive"; phone?: string | undefined; pin?: string | undefined; enablePin?: boolean | undefined; isTest?: boolean | undefined; }>;
  control: Control<{ name: string; email: string; role: string; branchId: string; status: "active" | "inactive"; phone?: string | undefined; pin?: string | undefined; enablePin?: boolean | undefined; isTest?: boolean | undefined; }, unknown, { name: string; email: string; role: string; branchId: string; status: "active" | "inactive"; enablePin: boolean; isTest: boolean; phone?: string | undefined; pin?: string | undefined; }>;
  activeRoles: Role[];
  branches: Branch[];
  enablePin: boolean | undefined;
  isSubmitting: boolean;
}

export default function StaffFormModal({ setIsModalOpen, t, handleSubmit, onSubmit, onInvalid, register, errors, control, activeRoles, branches, enablePin, isSubmitting }: StaffFormModalProps) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[150] flex items-center justify-center p-4 main-640:p-6">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setIsModalOpen(false)}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-surface rounded-3xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto relative z-10 border border-border"
      >
        <div className="p-6 border-b border-border flex justify-between items-center bg-surface-muted">
          <h2 className="text-xl font-black text-content">
            {t('staff.edit_employee_title')}
          </h2>
          <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm">
            <X size={24} className="text-content-muted" />
          </button>
        </div>
        <form onSubmit={handleSubmit(onSubmit, onInvalid)} className="p-8 space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase">{t('common.full_name')}</label>
            <div className="relative">
              <User className="absolute right-4 top-1/2 -translate-y-1/2 text-content-muted" size={20} />
              <input 
                {...register('name')}
                className={cn(
                  "w-full bg-surface border border-border rounded-xl py-4 pl-4 pr-12 outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-content",
                  errors.name && "ring-2 ring-danger border-danger"
                )}
              />
            </div>
            {errors.name && <p className="text-sm text-danger font-bold">{errors.name.message}</p>}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase">{t('staff.job_role')}</label>
            <Controller
              name="role"
              control={control}
              render={({ field }) => (
                <SmartSelect 
                  {...field}
                  className="w-full"
                  options={activeRoles.map(role => ({ value: role.roleKey, label: role.name }))}
                />
              )}
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase">{t('common.branch')}</label>
            <Controller
              name="branchId"
              control={control}
              render={({ field }) => (
                <SmartSelect 
                  {...field}
                  className={cn("w-full", errors.branchId && "ring-2 ring-danger")}
                  options={[
                    { value: '', label: t('staff.select_branch_placeholder') },
                    ...branches.map(branch => ({ value: branch.id, label: branch.name }))
                  ]}
                />
              )}
            />
            {errors.branchId && <p className="text-sm text-danger font-bold">{errors.branchId.message}</p>}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase">{t('common.email')}</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-content-muted" size={20} />
              <input 
                {...register('email')}
                className={cn(
                  "w-full bg-surface border border-border rounded-xl py-4 pr-4 pl-12 outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-content text-left",
                  errors.email && "ring-2 ring-danger border-danger"
                )}
                dir="ltr"
              />
            </div>
            {errors.email && <p className="text-sm text-danger font-bold">{errors.email.message}</p>}
          </div>
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase">{t('onboarding.fields.phone')}</label>
            <div className="relative">
              <Smartphone className="absolute left-4 top-1/2 -translate-y-1/2 text-content-muted" size={20} />
              <input 
                {...register('phone')}
                className={cn(
                  "w-full bg-surface border border-border rounded-xl py-4 pr-4 pl-12 outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-content text-left",
                  errors.phone && "ring-2 ring-danger border-danger"
                )}
                dir="ltr"
              />
            </div>
            {errors.phone && <p className="text-sm text-danger font-bold">{errors.phone.message}</p>}
          </div>
          {/* Enable PIN Flag */}
          <div className="flex items-center gap-3 p-4 bg-brand/5 rounded-2xl border border-brand/10">
            <input
              type="checkbox"
              id="enablePin"
              {...register('enablePin')}
              className="w-5 h-5 text-brand border-border rounded focus:ring-brand"
            />
            <div className="flex-1">
              <label htmlFor="enablePin" className="font-bold text-content block cursor-pointer">
                {t('staff.force_pin.enable_toggle')}
              </label>
              <p className="text-sm text-content-muted">{t('staff.pin_login_hint')}</p>
            </div>
          </div>
    
          {enablePin && (
            <div className="space-y-2">
              <label className="text-sm font-black text-content-muted uppercase">{t('staff.pin_field_label')}</label>
              <div className="relative">
                <Shield className="absolute right-4 top-1/2 -translate-y-1/2 text-content-muted" size={20} />
                <input 
                  {...register('pin')}
                  type="password"
                  maxLength={4}
                  placeholder="****"
                  className={cn(
                    "w-full bg-surface border border-border rounded-xl py-4 px-12 outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-center tracking-[0.5em] text-content",
                    errors.pin && "ring-2 ring-danger border-danger"
                  )}
                />
              </div>
              {errors.pin && <p className="text-sm text-danger font-bold">{errors.pin.message}</p>}
              <p className="text-sm text-brand font-bold mt-2">{t('staff.pin_leave_empty_hint')}</p>
            </div>
          )}
    
          {/* isTest Flag */}
          <div className="flex items-center gap-3 p-4 bg-warning/10 rounded-2xl border border-warning/20">
            <input
              type="checkbox"
              id="isTest"
              {...register('isTest')}
              className="w-5 h-5 text-brand border-border rounded focus:ring-brand"
            />
            <label htmlFor="isTest" className="text-sm font-bold text-warning flex items-center gap-2">
              <Icon name="seen-chalk" size={16} />
              {t('common.test_data')}
            </label>
          </div>
    
          <button 
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-brand text-white py-4 rounded-2xl font-black hover:bg-brand/90 shadow-xl shadow-brand/10 transition-all hover:scale-105 active:scale-95 mt-4 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? t('common.saving') : t('procurement.save_changes')}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
