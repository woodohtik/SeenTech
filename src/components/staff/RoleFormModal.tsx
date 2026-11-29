import { motion } from 'motion/react';
import { Plus, X } from 'lucide-react';
import type { Role } from '../../types';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Staff.tsx. */
interface RoleFormModalProps {
  setShowCreateRole: React.Dispatch<React.SetStateAction<boolean>>;
  setEditingRole: React.Dispatch<React.SetStateAction<Role | null>>;
  setNewRoleName: React.Dispatch<React.SetStateAction<string>>;
  setNewRoleDesc: React.Dispatch<React.SetStateAction<string>>;
  editingRole: Role | null;
  t: TFunction<"translation", undefined>;
  handleUpdateRole: (e: React.FormEvent<Element>) => Promise<void>;
  handleCreateRole: (e: React.FormEvent<Element>) => Promise<void>;
  newRoleName: string;
  newRoleDesc: string;
  isSavingPermissions: boolean;
}

export default function RoleFormModal({ setShowCreateRole, setEditingRole, setNewRoleName, setNewRoleDesc, editingRole, t, handleUpdateRole, handleCreateRole, newRoleName, newRoleDesc, isSavingPermissions }: RoleFormModalProps) {
  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[150] flex items-center justify-center p-4 main-640:p-6">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => {
          setShowCreateRole(false);
          setEditingRole(null);
          setNewRoleName('');
          setNewRoleDesc('');
        }}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative w-full max-w-md max-h-[90vh] overflow-y-auto bg-surface rounded-3xl shadow-2xl border border-border p-8"
      >
        <div className="flex items-center justify-between mb-8">
          <h3 className="text-xl font-black text-content">
            {editingRole ? t('settings_page.staff.permissions.edit_role') : t('settings_page.staff.permissions.add_custom_role')}
          </h3>
          <button 
            onClick={() => {
              setShowCreateRole(false);
              setEditingRole(null);
              setNewRoleName('');
              setNewRoleDesc('');
            }}
            className="p-2 hover:bg-surface-muted rounded-xl transition-all"
            aria-label={t('common.close')}
          >
            <X size={20} className="text-content-muted" />
          </button>
        </div>
    
        <form onSubmit={editingRole ? handleUpdateRole : handleCreateRole} className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase mr-2">{t('settings_page.staff.permissions.role_name')}</label>
            <input 
              type="text"
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              className="w-full bg-surface border border-border rounded-xl p-4 outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-content"
              placeholder={t('settings_page.staff.permissions.role_name_example')}
              required
            />
          </div>
    
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase mr-2">{t('settings_page.staff.permissions.role_desc')}</label>
            <textarea 
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              className="w-full bg-surface border border-border rounded-xl p-4 outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold h-24 resize-none text-content"
              placeholder={t('settings_page.staff.permissions.role_desc_placeholder')}
            />
          </div>
    
          <button 
            type="submit"
            disabled={isSavingPermissions || !newRoleName}
            className="w-full bg-brand text-white py-4 rounded-2xl font-black hover:bg-brand/90 shadow-xl shadow-brand/10 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSavingPermissions ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Plus size={20} />}
            <span>{editingRole ? t('settings_page.staff.permissions.save_changes') : t('settings_page.staff.permissions.create_role')}</span>
          </button>
        </form>
      </motion.div>
    </div>
  );
}
