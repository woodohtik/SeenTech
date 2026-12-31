import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { adminBillingStatus, listOnlinePayments, makeRenewalLink, BillingRefused, type OnlinePaymentRow } from '../../services/billingService';
import { PriceDisplay } from '../PriceDisplay';
import { Button } from '../ui/Button';
import { PageHeader } from '../ui/PageHeader';
import { openWhatsApp } from '../../utils/whatsapp';
import { localeOf } from '../../lib/direction';

type Status = Awaited<ReturnType<typeof adminBillingStatus>>;
function useBillingStatus(): Status | null {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    let alive = true;
    adminBillingStatus().then((s) => { if (alive) setStatus(s); }, () => undefined);
    return () => { alive = false; };
  }, []);
  return status;
}

/** Test or live, or what is missing for online payment to work (phase 7; phase 1's message to the platform). */
export function MoyasarMode() {
  const { t } = useTranslation();
  const status = useBillingStatus();
  if (!status) return null;
  if (!status.ready) {
    return (
      <p role="status" data-moyasar="off" className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm font-bold text-content">
        {t('saas.payments.off')} <span dir="ltr">{status.missing.join(' · ')}</span>
      </p>
    );
  }
  return (
    <span data-moyasar={status.mode} className={`inline-block rounded-full border px-3 py-1 text-sm font-black ${status.mode === 'live' ? 'border-success/30 text-success' : 'border-warning/40 bg-warning/10 text-content'}`}>
      {t(`saas.payments.mode.${status.mode}`)}
    </span>
  );
}

/** «رابط تجديد»: made (or the open one) for the shop, then copied or sent on WhatsApp by the platform's person. */
export function RenewalLinkButton({ tenantId, phone }: { tenantId: string; phone?: string | null }) {
  const { t, i18n } = useTranslation();
  const [link, setLink] = useState<{ url: string; expiresAt: string; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const make = async () => {
    setBusy(true);
    setError(null);
    try { setLink(await makeRenewalLink(tenantId)); } catch (err) {
      const reason = err instanceof BillingRefused ? err.reason : '';
      setError(t(`billing.online.error.${reason}`, { defaultValue: t('billing.online.error.provider_unavailable') }));
    } finally { setBusy(false); }
  };
  if (!link) return (
    <div className="space-y-2">
      <Button variant="secondary" onClick={() => void make()} loading={busy}>{t('saas.payments.renewal_link')}</Button>
      {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
    </div>
  );
  return (
    <div data-renewal-link className="space-y-2">
      <p dir="ltr" className="select-all break-all rounded-xl bg-surface-muted p-3 text-sm font-bold text-content">{link.url}</p>
      <p className="text-sm font-bold text-content-muted">
        <PriceDisplay amount={link.amount} /> · {t('saas.payments.link_until', { date: new Date(link.expiresAt).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'medium' }) })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => { void navigator.clipboard?.writeText(link.url).then(() => setCopied(true)); }}>{t(copied ? 'saas.payments.copied' : 'saas.payments.copy')}</Button>
        <Button variant="secondary" onClick={() => { openWhatsApp({ phone, message: t('saas.payments.whatsapp_text', { url: link.url }), kind: 'internal' }); }}>{t('saas.payments.whatsapp')}</Button>
      </div>
    </div>
  );
}

const NOTES = new Set(['amount_mismatch', 'payment_already_used', 'invoice_mismatch', 'no_paid_payment', 'lifetime_shop', 'plan_missing', 'purpose_not_supported', 'refunded_after_apply', 'refunded_before_apply', 'partly_refunded']);

/** The payment links and how each ended: one shop's, or every shop's. */
export function OnlinePaymentsList({ tenantId }: { tenantId?: string }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<OnlinePaymentRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    listOnlinePayments(tenantId).then((r) => { if (alive) setRows(r); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [tenantId]);
  const date = (iso: string) => new Date(iso).toLocaleString(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' });
  if (failed) return <p role="alert" className="py-4 text-sm font-bold text-danger">{t('saas.payments.load_failed')}</p>;
  if (!rows) return <p className="py-4 text-sm font-bold text-content-muted">{t('saas.payments.loading')}</p>;
  if (!rows.length) return <p className="py-4 text-sm font-bold text-content-muted">{t('saas.payments.empty')}</p>;
  return (
    <ul className="divide-y divide-border" data-online-payments>
      {rows.map((p) => (
        <li key={p.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
          <div className="min-w-0 space-y-0.5">
            {!tenantId && <Link to={`/admin/tailors/${p.tenant_id}?tab=subscription`} className="font-black text-brand">{p.tenants?.name || '—'}</Link>}
            <p className="font-bold text-content">{t(`saas.payments.purpose.${p.purpose}`)} · {t(`saas.payments.source.${p.source}`)}</p>
            <p className="font-bold text-content-muted">{date(p.paid_at || p.created_at)}{p.mode === 'test' ? ` · ${t('saas.payments.mode.test')}` : ''}</p>
            <p dir="ltr" className="break-all text-start text-sm text-content-muted">{p.moyasar_payment_id || p.moyasar_invoice_id || ''}</p>
            {p.note && NOTES.has(p.note) && <p className="font-bold text-danger">{t(`saas.payments.note.${p.note}`)}</p>}
          </div>
          <div className="text-end">
            <p className="font-black text-content"><PriceDisplay amount={p.amount_halalas / 100} /></p>
            <p className={`font-bold ${p.status === 'paid' ? 'text-success' : 'text-content-muted'}`}>{t(`saas.payments.status.${p.status}`)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** /admin/payments: every shop's online payments. */
export default function OnlinePaymentsPage() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <PageHeader title={t('saas.payments.title')} subtitle={t('saas.payments.refund_help')} />
      <MoyasarMode />
      <section className="rounded-2xl border border-border bg-surface p-5"><OnlinePaymentsList /></section>
    </div>
  );
}
