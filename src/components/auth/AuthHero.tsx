import React, { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';

// The brand panel's animated decoration (and with it the motion library)
// loads after the form has drawn (seen-performance-first-open-login-task.md Phase 2.4).
const LoginHeroDecor = lazy(() => import('../LoginHeroDecor'));

/**
 * The sign-in page's blue panel (moved out of Login.tsx, seen-auth-page-polish-task.md): solid brand colour
 * and floating icons naming the businesses سين serves, joined by a dashed "stitch" (LoginHeroDecor).
 * On a computer it stays at the top while the form's column scrolls, exactly as tall as the screen -- it
 * used to end half-way down a long sign-up, with an empty grey band under it.
 */
export function AuthHero() {
  const { t } = useTranslation();
  return (
    <div data-auth-hero=""
      className="hidden lg:flex lg:sticky lg:top-0 lg:h-dvh lg:self-start bg-brand p-12 items-center justify-center relative overflow-hidden">
      <div className="absolute inset-0 opacity-10">
        <div className="absolute top-0 left-0 w-96 h-96 bg-white rounded-full -translate-x-1/2 -translate-y-1/2 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-96 h-96 bg-white rounded-full translate-x-1/2 translate-y-1/2 blur-3xl" />
      </div>

      <Suspense fallback={null}>
        <LoginHeroDecor />
      </Suspense>

      <div className="relative z-10 text-white max-w-lg text-center">
        <p className="font-heading text-4xl font-black mb-4 leading-tight">{t('login.title')}</p>
        <p className="text-lg text-white/85 font-medium leading-relaxed">
          {t('login.subtitle')}
        </p>
      </div>
    </div>
  );
}
