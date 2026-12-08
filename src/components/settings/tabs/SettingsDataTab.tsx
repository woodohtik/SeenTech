import { AlertCircle, Database, Trash2, FileText } from 'lucide-react';
import { cn } from '../../../lib/utils';
import type { TFunction } from 'i18next';
import { AssistantOptInSetting } from '../../assistant/AssistantOptIn';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Settings.tsx. */
interface SettingsDataTabProps {
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  setShowResetConfirm: React.Dispatch<React.SetStateAction<boolean>>;
  isDeletingTestData: boolean;
  setShowAuditModal: React.Dispatch<React.SetStateAction<boolean>>;
}

export default function SettingsDataTab({ isRtl, t, setShowResetConfirm, isDeletingTestData, setShowAuditModal }: SettingsDataTabProps) {
  return (
    <div className="bg-surface p-5 main-640:p-8 main-720:p-10 rounded-2xl border border-border shadow-xl shadow-brand/5 space-y-6 main-720:space-y-10 w-full">
       <div className={cn("flex flex-col main-640:flex-row items-center main-640:items-start gap-4 border-b border-border pb-6 main-640:pb-8 text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
          <div className="p-4 bg-[var(--seen-danger-bg)] text-danger rounded-2xl shadow-inner">
            <Database size={32} />
          </div>
          <div>
            <h3 className="text-2xl font-black text-content">{t('settings_page.data.title', 'إدارة البيانات وسرية المعلومات')}</h3>
            <p className="text-sm text-content-muted font-medium mt-1 uppercase">{t('settings_page.data.subtitle', 'التحكم في سجلات النظام والبيانات المؤرشفة')}</p>
          </div>
        </div>
    
        <div className="space-y-6 main-720:space-y-8 w-full">
          <AssistantOptInSetting />
          <div className={cn("p-5 main-640:p-10 bg-danger/5 rounded-2xl border-2 border-dashed border-danger/20 space-y-6", isRtl ? "text-right" : "text-left")}>
            <div className={cn("flex flex-col main-640:flex-row items-center gap-4 text-danger text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
              <div className="p-3 bg-danger text-white rounded-2xl shadow-lg shadow-danger/20">
                <AlertCircle size={28} />
              </div>
              <h4 className="text-lg main-640:text-2xl font-black">{t('settings_page.data.critical_zone', 'حذف البيانات')}</h4>
            </div>
            <p className={cn("text-sm main-640:text-base text-danger/80 font-bold leading-relaxed max-w-2xl text-center", isRtl ? "main-640:text-right" : "main-640:text-left")}>
              {t('settings_page.data.critical_desc', 'حذف البيانات التجريبية سيمسح جميع السجلات التي تم تمييزها كـ "بيانات اختبار". هذا الإجراء مفيد جداً قبل الانتقال لبيئة التشغيل الفعلية (Go-Live) لتصفير عداد الطلبات والعملاء الوهميين.')}
            </p>
            <div className="pt-2 flex justify-center main-640:justify-start">
              <button
                onClick={() => setShowResetConfirm(true)}
                disabled={isDeletingTestData}
                className="flex items-center justify-center gap-2 main-640:gap-3 bg-danger text-white w-full main-640:w-auto px-5 main-640:px-6 py-3.5 main-640:py-4 rounded-xl font-black hover:bg-danger/90 transition-all shadow-xl shadow-danger/20 disabled:opacity-50 hover:scale-[1.02] active:scale-[0.98]"
              >
                {isDeletingTestData ? (
                  <div className="w-5 h-5 main-640:w-6 main-640:h-6 border-4 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
                ) : (
                  <Trash2 size={20} className="shrink-0" />
                )}
                <span className="text-sm main-640:text-lg">{t('settings_page.data.reset_system', 'تصفير النظام وحذف البيانات التجريبية')}</span>
              </button>
            </div>
          </div>
    
          <button
            onClick={() => setShowAuditModal(true)}
            className={cn(
              "w-full flex items-center gap-5 p-5 main-640:p-8 bg-surface rounded-2xl border-2 border-border border-dashed hover:border-success/40 hover:bg-success/5 transition-all group cursor-pointer",
              isRtl ? "text-right" : "text-left"
            )}
          >
            <div className="p-4 bg-surface-muted rounded-2xl shrink-0 group-hover:scale-110 transition-transform">
              <FileText size={28} className="text-success" />
            </div>
            <div className="min-w-0">
              <p className="font-black text-content">{t('settings_page.data.audit_title', 'سجل العمليات')}</p>
              <p className="text-sm text-content-muted font-bold mt-1">{t('settings_page.data.audit_desc', 'اضغط لفتح وعرض سجلات الموظفين والعمليات الحساسة')}</p>
            </div>
          </button>
        </div>
    </div>
  );
}
