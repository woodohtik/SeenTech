import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase/client';
import { Staff } from '../types';
import { Percent, Save, Loader2, Scissors } from 'lucide-react';
import { Icon } from './ui/Icon';
import { useToast } from '../contexts/ToastContext';
import { cn } from '../lib/utils';
import { NumberField } from './ui/NumberField';

interface AdminTailorCommissionsProps {
  tenantId: string;
}

export default function AdminTailorCommissions({ tenantId }: AdminTailorCommissionsProps) {
  const { t } = useTranslation();
  const [tailors, setTailors] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const { success, handleError } = useToast();

  useEffect(() => {
    fetchTailors();
  }, [tenantId]);

  const fetchTailors = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('staff')
        // pin_hash intentionally excluded — never expose bcrypt PIN hashes
        // in a multi-row listing (see security note in Staff.tsx).
        .select('id, name, email, phone, role, status, tenant_id, commission_type, commission_value, created_at')
        .eq('tenant_id', tenantId)
        .eq('role', 'tailor')
        .order('name');
        
      if (error) throw error;
      
      const parsedTailors = (data || []).map(t => ({
        id: t.id,
        name: t.name,
        email: t.email,
        phone: t.phone || '',
        role: t.role as any,
        status: t.status as any,
        tenantId: t.tenant_id,
        commission_type: t.commission_type || 'percentage',
        commission_value: t.commission_value || 0,
        createdAt: t.created_at,
      }));
      
      setTailors(parsedTailors);
    } catch (err: any) {
      handleError(err, t('settings_page.staff.commissions.fetch_error', 'فشل جلب بيانات الخياطين'));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async (id: string, type: 'percentage' | 'fixed_amount', value: number) => {
    try {
      setSavingId(id);
      const { error } = await supabase
        .from('staff')
        .update({
          commission_type: type,
          commission_value: value
        })
        .eq('id', id)
        .eq('tenant_id', tenantId);

      if (error) throw error;
      
      setTailors(prev => prev.map(t => 
        t.id === id ? { ...t, commission_type: type, commission_value: value } : t
      ));
      
      success(t('settings_page.staff.commissions.save_success', 'تم حفظ إعدادات العمولة بنجاح'));
    } catch (err: any) {
      handleError(err, t('settings_page.staff.commissions.save_error', 'فشل حفظ إعدادات العمولة'));
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 bg-surface rounded-2xl shadow-sm border border-border h-64">
        <Loader2 className="w-8 h-8 text-brand animate-spin" />
      </div>
    );
  }

  return (
    <div className="bg-surface rounded-3xl shadow-sm border border-border overflow-hidden">
      <div className="p-6 border-b border-border flex items-center gap-4">
        <div className="w-12 h-12 bg-brand/10 text-brand rounded-xl flex items-center justify-center shrink-0">
          <Scissors size={24} />
        </div>
        <div>
          <h2 className="text-xl font-bold text-content">{t('settings_page.staff.commissions.title', 'عمولات الخياطين')}</h2>
          <p className="text-sm text-content-muted mt-1">
            {t('settings_page.staff.commissions.subtitle', 'إدارة نسبة أو مبلغ العمولة المستحقة لكل خياط عند إنجاز القطع.')}
          </p>
        </div>
      </div>
      
      {tailors.length === 0 ? (
        <div className="p-12 text-center text-content-muted">
          {t('settings_page.staff.commissions.no_tailors', 'لا يوجد موظفين بدور "خياط" حالياً.')}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {tailors.map((tailor) => (
            <TailorCommissionRow 
              key={tailor.id} 
              tailor={tailor} 
              onSave={(type, value) => handleUpdate(tailor.id, type, value)}
              isSaving={savingId === tailor.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TailorCommissionRow({ 
  tailor, 
  onSave, 
  isSaving 
}: { 
  tailor: Staff; 
  onSave: (type: 'percentage' | 'fixed_amount', value: number) => void;
  isSaving: boolean;
}) {
  const { t } = useTranslation();
  const [type, setType] = useState<'percentage' | 'fixed_amount'>(tailor.commission_type || 'percentage');
  const [value, setValue] = useState<string>(tailor.commission_value?.toString() || '0');

  return (
    <div className="p-6 hover:bg-surface-muted/50 transition-colors flex flex-col main-720:flex-row main-720:items-center gap-6">
      <div className="flex-1">
        <h3 className="font-bold text-content text-lg">{tailor.name}</h3>
        <p className="text-sm text-content-muted mt-1" dir="ltr">{tailor.phone}</p>
      </div>

      <div className="flex flex-col main-640:flex-row items-stretch main-640:items-center gap-4 flex-1 max-w-2xl">
        {/* Radio Buttons for Type */}
        <div className="flex bg-surface-muted p-1 rounded-xl">
          <button
            onClick={() => setType('percentage')}
            className={cn(
              "flex-1 px-4 py-2 text-sm font-bold rounded-lg transition-all",
              type === 'percentage'
                ? "bg-surface text-content shadow-sm"
                : "text-content-muted hover:text-content hover:bg-surface/50"
            )}
          >
            {t('settings_page.staff.commissions.percentage', 'نسبة (%)')}
          </button>
          <button
            onClick={() => setType('fixed_amount')}
            className={cn(
              "flex-1 px-4 py-2 text-sm font-bold rounded-lg transition-all",
              type === 'fixed_amount'
                ? "bg-surface text-content shadow-sm"
                : "text-content-muted hover:text-content hover:bg-surface/50"
            )}
          >
            {t('settings_page.staff.commissions.fixed_amount', 'مبلغ ثابت')}
          </button>
        </div>

        {/* Value Input */}
        <div className="relative flex-1">
          <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-content-muted">
            {type === 'percentage' ? <Percent size={18} /> : <Icon name="seen-riyal" size={18} />}
          </div>
          <NumberField
            kind="money"
            value={value === '' ? null : Number(value)}
            onValueChange={(n) => setValue(n === null ? '' : String(n))}
            className="w-full pl-4 pr-10 py-2.5 bg-surface border border-border rounded-xl outline-none transition-all focus:ring-2 focus:ring-brand/20 focus:border-brand font-bold text-content text-left"
          />
        </div>

        {/* Save Button */}
        <button
          onClick={() => onSave(type, parseFloat(value) || 0)}
          disabled={isSaving || (type === tailor.commission_type && parseFloat(value) === tailor.commission_value)}
          className="px-6 py-2.5 bg-brand text-white font-bold rounded-xl hover:bg-brand/90 disabled:opacity-50 disabled:bg-surface-muted disabled:text-content-muted transition-all flex items-center justify-center gap-2 min-w-[120px]"
        >
          {isSaving ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <>
              <Save size={18} />
              {t('settings_page.staff.commissions.save', 'حفظ')}
            </>
          )}
        </button>
      </div>
    </div>
  );
}
