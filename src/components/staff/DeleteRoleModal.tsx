import { motion } from 'motion/react';
import { Trash2 } from 'lucide-react';
import type { Role } from '../../types';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Staff.tsx. */
interface DeleteRoleModalProps {
  isSavingPermissions: boolean;
  setRoleToDelete: React.Dispatch<React.SetStateAction<Role | null>>;
  t: TFunction<"translation", undefined>;
  roleToDelete: Role;
  executeDeleteRole: () => Promise<void>;
}

export default function DeleteRoleModal({ isSavingPermissions, setRoleToDelete, t, roleToDelete, executeDeleteRole }: DeleteRoleModalProps) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[150] flex items-center justify-center p-4 main-640:p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => !isSavingPermissions && setRoleToDelete(null)}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-sm max-h-[92dvh] overflow-y-auto bg-surface rounded-3xl shadow-2xl border border-border p-5 main-640:p-8"
      >
        <div className="w-20 h-20 bg-danger/10 rounded-full flex items-center justify-center mb-6 mx-auto">
          <Trash2 size={32} className="text-danger" />
        </div>
        
        <h3 className="text-xl font-black text-content text-center mb-2">{t('settings_page.staff.permissions.confirm_delete_title')}</h3>
        <p className="text-sm font-bold text-content-muted text-center mb-8 leading-relaxed">
          {t('settings_page.staff.permissions.confirm_delete_desc', { name: roleToDelete.name })}
        </p>
    
        <div className="flex gap-3">
          <button
            onClick={() => setRoleToDelete(null)}
            disabled={isSavingPermissions}
            className="flex-1 px-4 py-3 rounded-2xl font-black text-sm text-content-muted bg-surface-muted hover:bg-border transition-all disabled:opacity-50"
          >
            {t('settings_page.staff.permissions.cancel')}
          </button>
          <button
            onClick={executeDeleteRole}
            disabled={isSavingPermissions}
            className="flex-1 px-4 py-3 rounded-2xl font-black text-sm text-white bg-danger hover:bg-danger/90 transition-all shadow-xl shadow-danger/20 disabled:opacity-50 flex items-center justify-center"
          >
            {isSavingPermissions ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : t('settings_page.staff.permissions.confirm_delete')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
