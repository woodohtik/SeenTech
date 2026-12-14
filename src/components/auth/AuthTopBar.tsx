import React, { useEffect, useState } from 'react';
import { Globe, Home } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { cn } from '../../lib/utils';

const LANGUAGES = [
  { code: 'ar', name: 'العربية', dir: 'rtl' },
  { code: 'en', name: 'English', dir: 'ltr' },
  { code: 'ur', name: 'اردو', dir: 'rtl' },
] as const;

/**
 * The sign-in page's home button and language switch (moved out of Login.tsx as they were,
 * seen-auth-page-polish-task.md). On a phone the bar sticks to the top of the form's column and takes a
 * blurred background and a line once the page has scrolled 8px; on a computer it lies over the column's top.
 */
export function AuthTopBar() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const currentLanguage = LANGUAGES.find(l => l.code === i18n.language) || LANGUAGES[0];
  const changeLanguage = (code: string) => {
    i18n.changeLanguage(code);
    const dir = code === 'en' ? 'ltr' : 'rtl';
    document.documentElement.dir = dir;
    document.documentElement.lang = code;
    setIsLangMenuOpen(false);
  };

  return (
    <div data-auth-bar="" data-scrolled={scrolled ? 'true' : 'false'}
      className={cn(
        "sticky top-0 z-30 -mx-6 md:-mx-12 flex items-center justify-between px-6 md:px-12 py-3 pointer-events-none transition-[background-color,box-shadow] duration-200",
        "data-[scrolled=true]:bg-surface-muted/80 data-[scrolled=true]:backdrop-blur-md data-[scrolled=true]:shadow-[0_1px_0_var(--border)]",
        "lg:absolute lg:inset-x-0 lg:mx-0 lg:px-4 lg:py-4 lg:data-[scrolled=true]:bg-transparent lg:data-[scrolled=true]:backdrop-blur-none lg:data-[scrolled=true]:shadow-none"
      )}>
      <button
        onClick={() => navigate('/')}
        title={t('login.back_to_landing')}
        aria-label={t('login.back_to_landing')}
        className="pointer-events-auto p-3 bg-surface hover:bg-brand border border-border hover:border-brand rounded-2xl shadow-sm hover:shadow-md transition-all duration-300 text-content hover:text-white cursor-pointer group flex items-center justify-center active:scale-95"
      >
        <Home size={20} className="transition-all duration-300 group-hover:scale-110 text-current" />
      </button>

      <div className="pointer-events-auto relative">
        <button
          onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
          className="flex items-center gap-2 bg-surface px-4 py-2 rounded-xl shadow-sm border border-border hover:bg-surface-muted transition-colors cursor-pointer"
        >
          <Globe size={18} className="text-brand" />
          <span className="text-sm font-bold text-content">{currentLanguage.name}</span>
        </button>

        {isLangMenuOpen && (
          <div className="seen-enter-rise absolute top-full mt-2 right-0 bg-surface rounded-xl shadow-xl border border-border overflow-hidden min-w-[140px]">
            {LANGUAGES.map((lang) => (
              <button
                key={lang.code}
                onClick={() => changeLanguage(lang.code)}
                className={cn(
                  "w-full text-right px-4 py-3 text-sm font-medium hover:bg-surface-muted transition-colors flex items-center justify-between",
                  i18n.language === lang.code ? "text-brand bg-brand/5" : "text-content-muted"
                )}
              >
                <span>{lang.name}</span>
                {i18n.language === lang.code && <div className="w-1.5 h-1.5 rounded-full bg-brand" />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
