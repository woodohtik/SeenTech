import { Palette, HelpCircle } from 'lucide-react';
import ThemeSwitcher from '../../ThemeSwitcher';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Settings.tsx. */
interface SettingsAppearanceTabProps {
  t: TFunction<"translation", undefined>;
}

export default function SettingsAppearanceTab({ t }: SettingsAppearanceTabProps) {
  return (
    <div className="bg-surface p-4 main-640:p-6 main-900:p-8 rounded-2xl main-900:rounded-3xl border border-border shadow-xl shadow-brand/5 space-y-6 main-640:space-y-8">
      <div className="flex items-center gap-4 border-b border-border pb-6">
        <div className="p-3 bg-brand/10 text-brand rounded-2xl shadow-inner shrink-0">
          <Palette size={28} />
        </div>
        <div>
          <h3 className="text-xl main-640:text-2xl font-black text-content">{t('settings_page.appearance.title', 'هوية النظام البصرية')}</h3>
          <p className="text-sm text-content-muted font-medium mt-0.5">{t('settings_page.appearance.subtitle', 'خصص ألوان الواجهة والخطوط لتناسب العلامة التجارية لمتجرك')}</p>
        </div>
      </div>
      
      <div className="grid grid-cols-1 main-720:grid-cols-2 gap-4 main-640:gap-6">
        <div className="bg-surface-muted/30 p-4 main-640:p-6 rounded-2xl border border-border space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-brand text-white rounded-lg">
              <Palette size={18} />
            </div>
            <h4 className="font-black text-content uppercase text-sm">{t('settings_page.appearance.theme_title', 'ثيم الواجهة (Themes)')}</h4>
          </div>
          <p className="text-sm text-content-muted font-medium px-1">{t('settings_page.appearance.theme_desc', 'اختر الثيم الذي يرتاح له موظفوك أثناء العمل الطويل على النظام.')}</p>
          <ThemeSwitcher />
        </div>
    
        <div className="bg-surface-muted/30 p-4 main-640:p-6 rounded-2xl border border-border space-y-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-brand text-white rounded-lg">
              <HelpCircle size={18} />
            </div>
            <h4 className="font-black text-content uppercase text-sm">{t('settings_page.appearance.tour_title', 'الجولة الإرشادية التفاعلية')}</h4>
          </div>
          <p className="text-sm text-content-muted font-medium">{t('settings_page.appearance.tour_desc', 'إذا كنت بحاجة لإعادة استكشاف وظائف النظام وتدريب الموظفين الجدد، يمكنك إعادة تشغيل الجولة الإرشادية في أي وقت.')}</p>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('start_onboarding_tour'))}
            className="w-full bg-brand text-white font-black py-3 px-5 rounded-xl shadow-lg shadow-brand/20 hover:bg-brand/90 active:scale-95 transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
          >
            <HelpCircle size={18} />
            <span>{t('settings_page.appearance.restart_tour', 'إعادة تشغيل الجولة الإرشادية')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
