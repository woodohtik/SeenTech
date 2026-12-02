import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, MessageCircleMore } from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { openWhatsApp } from '../../utils/whatsapp';

/**
 * The referral link: the whole link on its own line (never cut), then copy
 * and WhatsApp, full width on a phone. «تم النسخ ✓» only after copying; the
 * hint under it says what a referral earns.
 */
export default function ReferralLinkCard({ link, reward, enabled }: { link: string; reward: number; enabled: boolean }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const copy = () => {
    navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    }).catch(() => { /* the field can still be selected by hand */ });
  };
  const share = () => openWhatsApp({ message: t('referral_dashboard.whatsapp_share_text', { link }), kind: 'marketing' });

  return (
    <Card className="p-5 @min-[640px]:p-6">
      <h2 className="mb-3 text-base font-bold text-content"><label htmlFor="referral-link">{t('referral_dashboard.your_link')}</label></h2>
      <input id="referral-link" readOnly value={link} dir="ltr" onFocus={(e) => e.currentTarget.select()}
        className="h-12 w-full rounded-xl border border-border bg-surface-muted px-3 text-start font-mono text-sm text-content" />
      <div className="mt-3 grid grid-cols-1 gap-2 @min-[480px]:grid-cols-2">
        <Button type="button" variant="secondary" disabled={!enabled} onClick={copy} className="h-12 w-full">
          <Copy size={18} aria-hidden="true" />
          <span aria-live="polite">{copied ? t('referral_dashboard.copied') : t('referral_dashboard.copy')}</span>
        </Button>
        {/* WhatsApp keeps its own green: another company's mark. */}
        <button type="button" disabled={!enabled} onClick={share}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-5 text-base font-bold text-[#0B3D1F] hover:bg-[#1EBE5B] disabled:opacity-50">
          <MessageCircleMore size={18} aria-hidden="true" />{t('referral_dashboard.share_whatsapp')}
        </button>
      </div>
      <p className="mt-3 text-sm text-content-muted">{t('referral_dashboard.link_hint', { reward })}</p>
    </Card>
  );
}
