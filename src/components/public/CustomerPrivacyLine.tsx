import React from 'react';
import { useTranslation } from 'react-i18next';

type Lang = 'ar' | 'en' | 'ur';
type Kind = 'measurements' | 'tracking';

// The Arabic lines are the founder's, word for word (the final texts' section 6).
const TEXT: Record<Kind, Record<Lang, { line: (shop: string) => string; link: string }>> = {
  measurements: {
    ar: { line: (shop) => `بياناتك تُرسل إلى «${shop}» لتفصيل طلبك، ويحفظها عبر منصة سِين.`, link: 'كيف نحمي بياناتك' },
    en: { line: (shop) => `Your data is sent to "${shop}" to tailor your order, and the shop keeps it through the Seen platform.`, link: 'How we protect your data' },
    ur: { line: (shop) => `آپ کا ڈیٹا آپ کے آرڈر کی سلائی کے لیے «${shop}» کو بھیجا جاتا ہے، اور دکان اسے سین پلیٹ فارم کے ذریعے محفوظ رکھتی ہے۔`, link: 'ہم آپ کے ڈیٹا کی حفاظت کیسے کرتے ہیں' },
  },
  tracking: {
    ar: { line: (shop) => `هذه الصفحة تعرض حالة طلبك لدى «${shop}».`, link: 'سياسة الخصوصية' },
    en: { line: (shop) => `This page shows the status of your order at "${shop}".`, link: 'Privacy policy' },
    ur: { line: (shop) => `یہ صفحہ «${shop}» کے پاس آپ کے آرڈر کی حالت دکھاتا ہے۔`, link: 'رازداری کی پالیسی' },
  },
};

/**
 * The line a shop's customer reads on the measurements link and on the order's
 * tracking page: whose page this is, and where the privacy policy is
 * (seen-trust-compliance-task.md, phase 4, finding ن3). The policy opens in a
 * new tab, in the page's language, so nothing typed is lost.
 */
export default function CustomerPrivacyLine({ kind, shopName, style }: { kind: Kind; shopName: string; style?: React.CSSProperties }) {
  const { i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' || i18n.language === 'ur' ? i18n.language : 'ar';
  const t = TEXT[kind][lang];
  if (!shopName) return null;
  return (
    <p data-customer-privacy={kind} style={{ margin: '12px 0 0', fontSize: 12, lineHeight: 1.8, color: 'inherit', ...style }}>
      {t.line(shopName)}{' '}
      <a href={lang === 'ar' ? '/privacy' : `/privacy?lang=${lang}`} target="_blank" rel="noopener noreferrer"
        style={{ display: 'inline-block', padding: '6px 0', fontWeight: 700, color: 'inherit', textDecoration: 'underline' }}>{t.link}</a>
    </p>
  );
}
