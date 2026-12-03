import React, { useState, useEffect } from 'react';
import { 
  Warehouse, 
  Store, 
  Plus, 
  MapPin, 
  Phone, 
  CheckCircle2, 
  AlertCircle,
  MoreVertical,
  X,
  Building2,
  ShieldCheck,
  ArrowRightLeft
} from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { handleFirestoreError, OperationType } from '../../lib/appErrors';
import { Branch } from '../../types';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../lib/utils';
import { SmartSelect } from '../ui/SmartSelect';
import Branding from '../Branding';
import StockTransferWorkflow from './StockTransferWorkflow';
import { useToast } from '../../contexts/ToastContext';
import { branchDisplayName } from '../../utils/fixedNames';

interface WarehouseManagementProps {
  tenantId: string;
}

const WarehouseManagement: React.FC<WarehouseManagementProps> = ({ tenantId }) => {
  const { t } = useTranslation();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);

  useEffect(() => {
    if (!tenantId) return;

    const fetchBranches = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('branches')
        .select('*')
        .eq('tenant_id', tenantId);
      
      if (error) {
        handleFirestoreError(error, OperationType.LIST, 'branches');
      } else {
        const mapped = (data || []).map(b => ({
          ...b,
          isMain: b.is_main
        }) as unknown as Branch);
        setBranches(mapped);
      }
      setLoading(false);
    };

    fetchBranches();

    const channel = supabase
      .channel('branches-admin-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'branches', filter: `tenant_id=eq.${tenantId}` }, () => {
        fetchBranches();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId]);

  const handleSave = async (data: any) => {
    try {
      const branchData = {
        name: data.name,
        location: data.location,
        phone: data.phone,
        type: data.type,
        is_main: data.isMain,
        updated_at: new Date().toISOString()
      };

      if (editingBranch) {
        await supabase
          .from('branches')
          .update(branchData)
          .eq('id', editingBranch.id);
      } else {
        await supabase
          .from('branches')
          .insert({
            ...branchData,
            tenant_id: tenantId,
            created_at: new Date().toISOString()
          });
      }
      setShowAddModal(false);
      setEditingBranch(null);
    } catch (error) {
      handleFirestoreError(error as any, editingBranch ? OperationType.UPDATE : OperationType.CREATE, 'branches');
    }
  };

  return (
    <div className="p-4 main-640:p-6 space-y-5 main-640:space-y-6">
      <div className="flex flex-col main-720:flex-row main-720:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <h2 className="text-xl main-640:text-3xl font-black text-content flex items-center gap-2 main-640:gap-3">
            <Building2 className="text-brand shrink-0" size={24} />
            {t('branches.title')}
          </h2>
          <p className="text-content-muted font-medium mt-1 text-sm main-640:text-base">{t('branches.subtitle')}</p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="flex items-center justify-center gap-2 bg-brand text-white px-5 main-640:px-6 py-2.5 rounded-2xl font-bold hover:bg-brand/90 transition-all shadow-lg shadow-brand/20 shrink-0 whitespace-nowrap w-full main-720:w-auto"
        >
          <Plus size={20} />
          {t('branches.add_location')}
        </button>
      </div>

      <div className="space-y-4">
        {branches.map((branch) => (
          <motion.div
            key={branch.id}
            layout
            className="bg-surface rounded-2xl main-640:rounded-3xl border border-border shadow-xs transition-all p-4 main-640:p-6 flex flex-col main-720:flex-row main-720:items-center justify-between gap-4 text-right"
          >
            {/* Right side: Branch identity & details */}
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <div className={cn(
                "p-3.5 main-640:p-4 rounded-2xl shrink-0 text-white shadow-xs",
                branch.type === 'warehouse' ? "bg-brand" : "bg-warning"
              )}>
                {branch.type === 'warehouse' ? <Warehouse size={22} /> : <Store size={22} />}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base main-640:text-lg font-black text-content truncate">{branchDisplayName(branch.name, t)}</h3>
                  {branch.isMain && (
                    <span className="flex items-center gap-1 bg-[var(--seen-success-bg)] text-success px-2 py-0.5 rounded-full text-sm font-black uppercase border border-success/10 shrink-0">
                      <ShieldCheck size={10} />
                      {t('branches.master')}
                    </span>
                  )}
                  <span className={cn(
                    "px-2 py-0.5 rounded-full text-sm font-black uppercase border shrink-0",
                    branch.type === 'warehouse' ? "bg-brand/5 text-brand border-brand/10" : "bg-[var(--seen-warning-bg)] text-warning border-warning/10"
                  )}>
                    {t(`inventory.type_${branch.type}`)}
                  </span>
                </div>
                <div className="flex flex-col main-640:flex-row main-640:items-center gap-2 main-640:gap-4 text-content-muted text-sm">
                  <div className="flex items-center gap-1.5">
                    <MapPin size={14} className="text-brand shrink-0" />
                    <span className="truncate">{branch.location}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone size={14} className="text-brand shrink-0" />
                    <bdi dir="ltr" className="shrink-0">{branch.phone}</bdi>
                  </div>
                </div>
              </div>
            </div>

            {/* Left side: Status and actions */}
            <div className="flex items-center justify-between main-720:justify-end gap-3 pt-3 main-720:pt-0 border-t border-border/50 main-720:border-none">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-success rounded-full animate-pulse" />
                <span className="text-sm font-black text-content-muted uppercase">{t('common.active')}</span>
              </div>
              
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => {
                    setEditingBranch(branch);
                    setShowAddModal(true);
                  }}
                  className="px-4 py-2 bg-surface-muted hover:bg-brand/10 hover:text-brand text-content font-bold text-sm rounded-xl transition-all cursor-pointer border border-border/40"
                >
                  {t('branches.edit_branch')}
                </button>
                <button className="px-4 py-2 bg-brand/5 hover:bg-brand text-brand hover:text-white font-bold text-sm rounded-xl transition-all cursor-pointer">
                  {t('branches.view_stock')}
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {showAddModal && (
          <BranchModal 
            onClose={() => {
              setShowAddModal(false);
              setEditingBranch(null);
            }}
            onSave={handleSave}
            initialData={editingBranch}
          />
        )}
      </AnimatePresence>
    </div>
  );
};

const BranchModal = ({ onClose, onSave, initialData }: any) => {
  const { t } = useTranslation();
  const { error: toastError } = useToast();
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  const [formData, setFormData] = useState(initialData ? {
    name: initialData.name || '',
    location: initialData.location || '',
    phone: initialData.phone || '',
    type: initialData.type || 'store',
    isMain: !!initialData.is_main
  } : {
    name: '',
    location: '',
    phone: '',
    type: 'store',
    isMain: false
  });

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/60 backdrop-blur-md" 
        onClick={onClose} 
      />
      <motion.div 
        initial={{ scale: 0.9, opacity: 0, y: 20 }} 
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="bg-surface w-full max-w-lg rounded-3xl shadow-2xl relative z-10 max-h-[92dvh] overflow-y-auto border border-border"
      >
        <div className="p-5 main-640:p-8 border-b border-border flex justify-between items-center gap-3 bg-surface-muted/50">
          <div className="flex items-center gap-3 main-640:gap-4 min-w-0">
            <div className="p-3 main-640:p-4 bg-brand text-white rounded-2xl shadow-lg shadow-brand/20 shrink-0">
              <Building2 size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg main-640:text-2xl font-black text-content truncate">
                {initialData ? t('branches.edit_location') : t('branches.add_location')}
              </h2>
              <p className="text-sm text-content-muted font-bold uppercase truncate">{t('branches.location_details')}</p>
            </div>
          </div>
          <button aria-label={t('common.close')} onClick={onClose} className="p-2 hover:bg-surface rounded-full transition-colors shadow-sm shrink-0 min-w-11 min-h-11 inline-flex items-center justify-center">
            <X size={22} className="text-content-muted" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const missing: string[] = [];
            const errors: Record<string, boolean> = {};
            if (!formData.name.trim()) { errors.name = true; missing.push(t('branches.name')); }
            if (!formData.phone.trim()) { errors.phone = true; missing.push(t('branches.phone')); }
            if (!formData.location.trim()) { errors.location = true; missing.push(t('branches.location')); }
            setFieldErrors(errors);
            if (missing.length > 0) {
              toastError(t('branches.missing_fields_prompt', { fields: missing.join(t('common.list_separator')) }));
              setTimeout(() => {
                document.querySelector('.ring-danger, [aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 50);
              return;
            }
            onSave(formData);
          }}
          className="p-5 main-640:p-8 space-y-5 main-640:space-y-6"
        >
          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase ml-1">{t('branches.name')}</label>
            <input
              aria-invalid={fieldErrors.name}
              value={formData.name}
              onChange={e => {
                setFormData({...formData, name: e.target.value});
                if (fieldErrors.name) setFieldErrors({ ...fieldErrors, name: false });
              }}
              className={cn(
                "w-full px-5 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-content",
                fieldErrors.name && "ring-2 ring-danger border-danger"
              )}
            />
          </div>

          <div className="grid grid-cols-1 main-640:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-black text-content-muted uppercase ml-1">{t('branches.type')}</label>
              <SmartSelect
                value={formData.type}
                onChange={val => setFormData({...formData, type: val as any})}
                options={[
                  { value: 'store', label: t('inventory.type_store') },
                  { value: 'warehouse', label: t('inventory.type_warehouse') }
                ]}
                className="w-full"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-black text-content-muted uppercase ml-1">{t('branches.phone')}</label>
              <input
                aria-invalid={fieldErrors.phone}
                value={formData.phone}
                onChange={e => {
                  setFormData({...formData, phone: e.target.value});
                  if (fieldErrors.phone) setFieldErrors({ ...fieldErrors, phone: false });
                }}
                className={cn(
                  "w-full px-5 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-content",
                  fieldErrors.phone && "ring-2 ring-danger border-danger"
                )}
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-black text-content-muted uppercase ml-1">{t('branches.location')}</label>
            <input
              aria-invalid={fieldErrors.location}
              value={formData.location}
              onChange={e => {
                setFormData({...formData, location: e.target.value});
                if (fieldErrors.location) setFieldErrors({ ...fieldErrors, location: false });
              }}
              className={cn(
                "w-full px-5 py-3 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-semibold text-content",
                fieldErrors.location && "ring-2 ring-danger border-danger"
              )}
            />
          </div>

          <div className="flex items-center gap-3 p-4 bg-surface-muted rounded-2xl">
            <input 
              type="checkbox"
              id="isMain"
              checked={formData.isMain}
              onChange={e => setFormData({...formData, isMain: e.target.checked})}
              className="w-5 h-5 text-brand rounded-lg focus:ring-brand border-none"
            />
            <label htmlFor="isMain" className="text-sm font-bold text-content-muted cursor-pointer">
              {t('branches.set_as_master')}
            </label>
          </div>

          <button 
            type="submit"
            className="w-full bg-brand text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-brand/20 hover:bg-brand/90 transition-all mt-4"
          >
            {t('common.save')}
          </button>
        </form>
      </motion.div>
    </div>
  );
};

export default WarehouseManagement;
