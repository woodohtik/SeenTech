import { Store, Bell, CheckCircle2, Database, FileText } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../../lib/utils';
import type { UseFormHandleSubmit, UseFormRegister } from 'react-hook-form';
import type { TFunction } from 'i18next';
import type { SettingsFormValues } from './settingsForm';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Settings.tsx. */
interface SettingsNotificationsTabProps {
  handleSubmit: UseFormHandleSubmit<SettingsFormValues, { name: string; address: string; commercialRegister: string; inventoryStrategy: "decentralized" | "centralized"; phone?: string | undefined; city?: string | undefined; postalCode?: string | undefined; logoUrl?: string | undefined; currencySymbol?: string | undefined; measurementUnit?: "inch" | "cm" | undefined; fabricEstimate?: { wasteCm: number; defaultWidthCm: number; narrowWidthCm: number; } | undefined; taxSettings?: { enabled: boolean; vatRate: number; tailoringTaxType: "exclusive" | "inclusive" | "exempt"; trn?: string | undefined; legalName?: string | undefined; } | undefined; notificationSettings?: { lowStock: boolean; newOrder: boolean; dailyClose: boolean; tomorrowDelivery: boolean; } | undefined; }>;
  onSave: (data: any) => Promise<void>;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  register: UseFormRegister<SettingsFormValues>;
  canEdit: boolean;
  saveSuccess: boolean;
  isSubmitting: boolean;
}

export default function SettingsNotificationsTab({ handleSubmit, onSave, isRtl, t, register, canEdit, saveSuccess, isSubmitting }: SettingsNotificationsTabProps) {
  return (
    <form onSubmit={handleSubmit(onSave)} className="bg-surface p-5 main-640:p-8 main-720:p-10 rounded-2xl border border-border shadow-xl shadow-brand/5 space-y-6 main-720:space-y-10 w-full">
       <div className={cn("flex flex-col main-640:flex-row items-center main-640:items-start gap-4 border-b border-border pb-6 main-640:pb-8 text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
          <div className="p-4 bg-[var(--seen-warning-bg)] text-warning rounded-2xl shadow-inner">
            <Bell size={32} />
          </div>
          <div>
            <h3 className="text-2xl font-black text-content">{t('settings_page.notifications.title', 'إشعارات النظام والبريد')}</h3>
            <p className="text-sm text-content-muted font-medium mt-1 uppercase">{t('settings_page.notifications.subtitle', 'تحكم في تنبيهات المتصفح وإشعارات الجوال')}</p>
          </div>
        </div>
    
        <div className="space-y-4 w-full">
          {[
            { field: 'notificationSettings.lowStock', title: t('settings_page.notifications.low_stock_title', 'تحذيرات المخزون المنخفض'), desc: t('settings_page.notifications.low_stock_desc', 'سيتم تنبيهك عندما تصل كمية أحد أصناف المخزون للحد الأدنى.'), icon: Database, color: 'text-danger' },
            { field: 'notificationSettings.newOrder', title: t('settings_page.notifications.new_order_title', 'إشعارات الطلبات الجديدة'), desc: t('settings_page.notifications.new_order_desc', 'إشعار فوري عند قيام أي موظف بإنشاء فاتورة بيع جديدة.'), icon: Store, color: 'text-brand' },
            { field: 'notificationSettings.dailyClose', title: t('settings_page.notifications.daily_close_title', 'تقارير الإغلاق اليومية'), desc: t('settings_page.notifications.daily_close_desc', 'ملخص بالأرباح والخسائر والمبيعات فور إغلاق الوردية.'), icon: FileText, color: 'text-success' },
            { field: 'notificationSettings.tomorrowDelivery', title: t('settings_page.notifications.tomorrow_delivery_title', 'مواعيد تسليم الغد'), desc: t('settings_page.notifications.tomorrow_delivery_desc', 'تنبيه لقائمة العملاء الذين يجب تسليم طلباتهم في اليوم التالي.'), icon: Bell, color: 'text-warning' },
          ].map((item) => (
            <label key={item.title} className="flex flex-col main-640:flex-row items-stretch main-640:items-center justify-between p-5 main-640:p-8 bg-surface-muted/30 hover:bg-surface border-2 border-transparent hover:border-border rounded-2xl transition-all group gap-4 cursor-pointer">
              <div className={cn("flex flex-col main-640:flex-row items-center main-640:items-start gap-4 text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
                <div className={cn("p-4 bg-white rounded-2xl shadow-sm transition-transform group-hover:scale-110 shrink-0", item.color)}>
                  <item.icon size={26} />
                </div>
                <div className="space-y-1">
                  <p className="text-lg font-black text-content">{item.title}</p>
                  <p className="text-sm text-content-muted font-medium leading-relaxed max-w-md">{item.desc}</p>
                </div>
              </div>
              <div className="flex justify-end main-640:justify-start">
                <span className="relative inline-flex items-center">
                  <input type="checkbox" className="sr-only peer" {...register(item.field as any)} />
                  <div className="w-14 h-7 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[3px] after:start-[3px] after:bg-white after:border-border after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand"></div>
                </span>
              </div>
            </label>
          ))}
        </div>
    
        {canEdit && (
          <div className="pt-5 border-t border-border flex flex-col main-640:flex-row justify-end items-stretch main-640:items-center gap-3 w-full">
            {saveSuccess && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="flex items-center gap-2 px-3.5 py-2 bg-[var(--seen-success-bg)] text-success border border-success/20 rounded-xl text-sm font-bold"
              >
                <CheckCircle2 size={16} />
                <span>{t('settings_page.notifications.save_success', 'تم حفظ إعدادات التنبيهات بنجاح')}</span>
              </motion.div>
            )}
            <button 
              type="submit"
              disabled={isSubmitting}
              className={cn(
                "px-6 main-640:px-8 py-3 rounded-xl font-black transition-all shadow-lg disabled:opacity-50 hover:scale-102 active:scale-98 flex items-center justify-center gap-2 text-white cursor-pointer text-sm",
                saveSuccess ? "bg-success shadow-success/20" : "bg-brand hover:bg-brand/90 shadow-brand/20"
              )}
            >
              {isSubmitting ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : saveSuccess ? (
                <CheckCircle2 size={18} />
              ) : null}
              <span>{isSubmitting ? t('settings_page.notifications.saving', 'جاري الحفظ...') : saveSuccess ? t('settings_page.notifications.save_success', 'تم الحفظ بنجاح') : t('settings_page.notifications.save_btn', 'حفظ إعدادات التنبيهات')}</span>
            </button>
          </div>
        )}
    </form>
  );
}
