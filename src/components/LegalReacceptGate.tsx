import { getActingSession } from '../lib/actingSession';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, LogOut } from 'lucide-react';
import { supabase } from '../lib/supabase/client';
import { useAuth } from '../contexts/AuthContext';
import { PRIVACY_VERSION, TERMS_VERSION } from '../legal/legalVersions';
import { SHOP_DELETE_WITHIN_DAYS, SHOP_EXPORT_DAYS } from '../legal/shopRetention';
import { exportTenantData } from '../services/tenantExportService';
import { DialogFrame } from './ui/DialogFrame';

type Lang = 'ar' | 'en' | 'ur';
const TEXT: Record<Lang, { title: string; lead: string; changes: string[]; terms: string; privacy: string; refund: string; agree: string; exportData: string; logout: string; failed: string }> = {
  ar: {
    title: 'حدّثنا الشروط وسياسة الخصوصية',
    lead: 'قبل أن تكمل، اطّلع على النسخة الجديدة ووافق عليها. أهم ما تغيّر:',
    changes: [
      'ضمان استرجاع 30 يوماً من تفعيل أول اشتراك مدفوع، وسياسة استرجاع مستقلة.',
      `بعد انتهاء الاشتراك أو التجربة تبقى بياناتك ${SHOP_EXPORT_DAYS} يوماً للتصدير أو التجديد، ثم تُحذف خلال ${SHOP_DELETE_WITHIN_DAYS} يوماً.`,
      'المساعد الذكي مقفل حتى يفعّله صاحب المحل.',
      'جدول يوضح من يعالج البيانات معنا وأين.',
      'نبلغك قبل أي تغيير في السعر أو الشروط بـ 30 يوماً.',
    ],
    terms: 'شروط الاستخدام', privacy: 'سياسة الخصوصية', refund: 'سياسة الاسترجاع',
    agree: 'أوافق', exportData: 'تصدير بياناتي', logout: 'تسجيل الخروج', failed: 'تعذّر تسجيل موافقتك. حاول مرة أخرى.',
  },
  en: {
    title: 'We updated the terms and the privacy policy',
    lead: 'Before you continue, read the new version and agree to it. What changed most:',
    changes: [
      'A 30-day refund guarantee from the activation of the first paid subscription, and a refund policy of its own.',
      `After the subscription or the trial ends your data stays ${SHOP_EXPORT_DAYS} days for export or renewal, then is deleted within ${SHOP_DELETE_WITHIN_DAYS} days.`,
      'The smart assistant is locked until the shop owner turns it on.',
      'A table showing who processes the data with us, and where.',
      'We tell you 30 days before any change to the price or the terms.',
    ],
    terms: 'Terms of use', privacy: 'Privacy policy', refund: 'Refund policy',
    agree: 'I agree', exportData: 'Export my data', logout: 'Sign out', failed: 'Your agreement could not be recorded. Try again.',
  },
  ur: {
    title: 'ہم نے شرائط اور رازداری کی پالیسی اپ ڈیٹ کی ہے',
    lead: 'آگے بڑھنے سے پہلے نیا ورژن پڑھیں اور اس سے اتفاق کریں۔ اہم تبدیلیاں:',
    changes: [
      'پہلی ادا شدہ سبسکرپشن کے فعال ہونے سے 30 دن کی رقم واپسی کی ضمانت، اور رقم واپسی کی الگ پالیسی۔',
      `سبسکرپشن یا آزمائش ختم ہونے کے بعد آپ کا ڈیٹا ایکسپورٹ یا تجدید کے لیے ${SHOP_EXPORT_DAYS} دن رہتا ہے، پھر ${SHOP_DELETE_WITHIN_DAYS} دن کے اندر حذف ہو جاتا ہے۔`,
      'اسمارٹ اسسٹنٹ اس وقت تک مقفل ہے جب تک دکان کا مالک اسے چالو نہ کرے۔',
      'ایک جدول جو بتاتا ہے کہ ہمارے ساتھ ڈیٹا کون اور کہاں پروسیس کرتا ہے۔',
      'قیمت یا شرائط میں کسی بھی تبدیلی سے 30 دن پہلے ہم آپ کو بتاتے ہیں۔',
    ],
    terms: 'استعمال کی شرائط', privacy: 'رازداری کی پالیسی', refund: 'رقم واپسی کی پالیسی',
    agree: 'میں متفق ہوں', exportData: 'میرا ڈیٹا ایکسپورٹ کریں', logout: 'لاگ آؤٹ', failed: 'آپ کی منظوری ریکارڈ نہیں ہو سکی۔ دوبارہ کوشش کریں۔',
  },
};

/** The owner agreed to other versions than today's (or to none): they are asked again. */
export function needsReaccept(row: { terms_version?: string | null; privacy_version?: string | null } | null | undefined): boolean {
  return !row || row.terms_version !== TERMS_VERSION || row.privacy_version !== PRIVACY_VERSION;
}

/**
 * «حدّثنا الشروط وسياسة الخصوصية» (seen-trust-compliance-task.md, phase 2 item 4):
 * when the texts' version is not the one the shop's owner agreed to, the owner
 * sees this on entering and cannot go on without «أوافق» -- but can always sign
 * out and export the shop's data. The agreement is recorded by the same function
 * as at sign-up (accept_legal_terms: the versions and the time). Staff are not
 * asked: the agreement is the owner's -- nor is an employee who unlocked the
 * owner's device by PIN (`staffId` re-reads it when the person changes).
 */
export default function LegalReacceptGate({ tenantId, staffId }: { tenantId: string; staffId?: string | null }) {
  const { i18n } = useTranslation();
  const { user, logout } = useAuth();
  const [shop, setShop] = useState<{ name: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const uid = user?.id;

  useEffect(() => {
    let live = true;
    setShop(null);
    if (!uid) return;
    void (async () => {
      const { data: tenant } = await supabase.from('tenants').select('owner_uid, name').eq('id', tenantId).maybeSingle();
      if (!live || !tenant || tenant.owner_uid !== uid) return;
      // A shared device unlocked by PIN: the account is the owner's, the person may not be.
      const acting = getActingSession();
      if (acting) {
        const { data: person } = await supabase.from('staff').select('uid').eq('id', acting.staffId).maybeSingle();
        if (!live || person?.uid !== uid) return;
      }
      const { data: row, error: rowError } = await supabase.from('users').select('terms_version, privacy_version').eq('id', uid).maybeSingle();
      // A failed read is not an agreement to ask for: the next entry asks.
      if (live && !rowError && needsReaccept(row)) setShop({ name: tenant.name ?? null });
    })();
    return () => { live = false; };
  }, [tenantId, uid, staffId]);

  if (!shop) return null;
  const lang: Lang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  const t = TEXT[lang];
  const link = 'inline-flex min-h-12 items-center font-black text-brand underline';

  const agree = async () => {
    setBusy(true);
    setError(false);
    const { error: rpcError } = await supabase.rpc('accept_legal_terms', { p_terms_version: TERMS_VERSION, p_privacy_version: PRIVACY_VERSION });
    setBusy(false);
    if (rpcError) setError(true);
    else setShop(null);
  };

  return (
    // Esc does not close it: the way out is «أوافق», or signing out.
    <DialogFrame onClose={() => {}} labelledBy="legal-reaccept-title" dir={lang === 'en' ? 'ltr' : 'rtl'}
      overlayClassName="flex items-center justify-center p-4"
      panelClassName="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-border bg-surface p-6 shadow-2xl sm:p-8">
      <div data-legal-reaccept="" lang={lang} className="space-y-4">
        <h2 id="legal-reaccept-title" className="text-xl font-black text-content">{t.title}</h2>
        <p className="text-sm font-bold leading-relaxed text-content-muted">{t.lead}</p>
        <ul className="list-disc space-y-2 ps-5 text-sm font-bold leading-relaxed text-content">
          {t.changes.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <p className="flex flex-wrap gap-x-5 text-sm">
          <a href="/terms" target="_blank" rel="noopener noreferrer" className={link}>{t.terms}</a>
          <a href="/privacy" target="_blank" rel="noopener noreferrer" className={link}>{t.privacy}</a>
          <a href="/refund" target="_blank" rel="noopener noreferrer" className={link}>{t.refund}</a>
        </p>
        {error && <p role="alert" className="text-sm font-black text-danger">{t.failed}</p>}
        <button type="button" disabled={busy} onClick={agree}
          className="min-h-12 w-full cursor-pointer rounded-xl bg-brand px-4 text-base font-black text-white disabled:opacity-50">{t.agree}</button>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => { void exportTenantData(tenantId, shop.name).catch(() => setError(true)); }}
            className="inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-border px-4 text-sm font-black text-content">
            <Download size={16} aria-hidden="true" />{t.exportData}
          </button>
          <button type="button" onClick={() => { void logout(); }}
            className="inline-flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-border px-4 text-sm font-black text-content">
            <LogOut size={16} aria-hidden="true" />{t.logout}
          </button>
        </div>
      </div>
    </DialogFrame>
  );
}
