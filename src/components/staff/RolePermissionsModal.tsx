import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, XCircle, CheckCircle2, X, ChevronDown } from 'lucide-react';
import { Role, PermissionKey } from '../../types';
import { cn } from '../../lib/utils';
import { SHOWN_PERMISSIONS } from '../../constants/permissions';
import { getCategoryKey } from './getCategoryKey';

const RolePermissionsModal = ({ role, onClose }: { role: Role; onClose: () => void }) => {
  const { t } = useTranslation();
  const transCat = (cat: string): string => t(`settings_page.staff.permissions.categories.${getCategoryKey(cat)}`, { defaultValue: cat });
  const transPermName = (permId: string, cat: string, defaultName: string): string => t(`settings_page.staff.permissions.items.${permId}.${getCategoryKey(cat)}.name`, { defaultValue: defaultName });
  const transPermDesc = (permId: string, cat: string, defaultDesc: string): string => t(`settings_page.staff.permissions.items.${permId}.${getCategoryKey(cat)}.description`, { defaultValue: defaultDesc });
  const categories = Array.from(new Set(SHOWN_PERMISSIONS.map(p => p.categoryKey)));
  const [expandedCategories, setExpandedCategories] = useState<string[]>([]);

  const toggleCategory = (category: string) => {
    setExpandedCategories(prev => 
      prev.includes(category) 
        ? prev.filter(c => c !== category)
        : [...prev, category]
    );
  };

  const toggleAll = () => {
    if (expandedCategories.length === categories.length) {
      setExpandedCategories([]);
    } else {
      setExpandedCategories(categories);
    }
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[200] flex items-center justify-center p-4 main-640:p-6">
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm" 
        onClick={onClose} 
      />
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: 20 }} 
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-2xl rounded-3xl shadow-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="p-8 border-b border-border flex justify-between items-center bg-surface-muted/50">
          <div className="flex items-center gap-4">
            <div className="p-4 bg-brand text-white rounded-2xl shadow-lg shadow-brand/10">
              <Shield size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-black text-content">{t('settings_page.staff.permissions.role_permissions', { name: role.name })}</h2>
              <p className="text-sm text-content-muted font-bold uppercase">{t('staff.role_matrix_subtitle')}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={toggleAll}
              className="text-sm font-bold text-brand hover:text-brand/80 transition-colors"
            >
              {expandedCategories.length === categories.length ? t('settings_page.staff.permissions.collapse_all') : t('settings_page.staff.permissions.expand_all')}
            </button>
            <button aria-label={t('common.close')} onClick={onClose} className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm bg-surface min-w-11 min-h-11 inline-flex items-center justify-center">
              <X size={24} className="text-content-muted" />
            </button>
          </div>
        </div>

        <div className="p-8 overflow-y-auto space-y-4">
          {categories.map(category => {
            const isExpanded = expandedCategories.includes(category);
            const categoryPerms = SHOWN_PERMISSIONS.filter(p => p.categoryKey === category);
            
            return (
              <div key={category} className="bg-surface rounded-2xl border border-border overflow-hidden">
                <button 
                  onClick={() => toggleCategory(category)}
                  className="w-full p-4 bg-surface-muted/30 flex items-center justify-between group transition-colors hover:bg-surface-muted/50"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-1.5 h-5 bg-brand rounded-full" />
                    <h3 className="text-sm font-black text-brand uppercase">{transCat(category)}</h3>
                    <span className="bg-brand/10 text-brand text-sm px-2 py-0.5 rounded-full font-black">
                      {categoryPerms.length}
                    </span>
                  </div>
                  <div className={cn(
                    "p-1.5 rounded-lg bg-surface border border-border text-content-muted transition-all",
                    isExpanded ? "rotate-180 text-brand border-brand/20" : ""
                  )}>
                    <ChevronDown size={14} />
                  </div>
                </button>
                
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="p-4 border-t border-border">
                        <div className="grid grid-cols-1 main-720:grid-cols-2 gap-4">
                          {categoryPerms.map(perm => {
                            const isEnabled = role.permissions[perm.id as PermissionKey];
                            return (
                              <div key={perm.id} className="flex items-center justify-between p-4 bg-surface-muted rounded-2xl border border-border/50">
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold text-content">{transPermName(perm.id, perm.categoryKey, perm.name)}</span>
                                  <span className="text-sm text-content-muted font-medium">{transPermDesc(perm.id, perm.categoryKey, perm.description)}</span>
                                </div>
                                {isEnabled ? (
                                  <div className="bg-[var(--seen-success-bg)] text-success p-1 rounded-full">
                                    <CheckCircle2 size={16} />
                                  </div>
                                ) : (
                                  <div className="bg-[var(--seen-danger-bg)] text-danger p-1 rounded-full">
                                    <XCircle size={16} />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        <div className="p-8 bg-surface-muted/50 border-t border-border">
          <button 
            onClick={onClose}
            className="w-full bg-brand text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-brand/10 hover:bg-brand/90 transition-all"
          >
            {t('common.close')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default RolePermissionsModal;
