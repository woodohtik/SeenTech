import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { BillingRefused, readPayment, type BillingResult } from '../../services/billingService';
import { PriceDisplay } from '../PriceDisplay';
import { Button } from '../ui/Button';
import { localeOf } from '../../lib/direction';

const EVERY_MS = 3000;
const TIMES = 20;

export type ResultView = 'paid' | 'checking' | 'held' | 'refunded' | 'not_done';
/** What to say: only the server's word that the year was given is «paid». */
export function resultView(r: BillingResult | null): ResultView {
  if (!r || r.status === 'pending') return 'checking';
  if (r.status === 'refunded') return 'refunded';
  if (r.applied) return 'paid';
  return r.status === 'paid' ? 'held' : 'not_done';
}

const LOOK = {
  paid: { icon: CheckCircle2, color: 'text-success' },
  checking: { icon: Clock, color: 'text-warning' },
  held: { icon: Clock, color: 'text-warning' },
  refunded: { icon: XCircle, color: 'text-content-muted' },
  not_done: { icon: XCircle, color: 'text-danger' },
} as const;

/**
 * /billing/result (seen-moyasar-payments-task.md, phase 4): where Moyasar sends the shop back. It asks the server,
 * which asks Moyasar -- the address's own words (status=paid) are not read. Outside the app's lock and PIN screens,
 * so a locked shop sees it too.
 */
export default function BillingResultPage() {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  const id = params.get('ref') || '';
  const { user } = useAuth();
  const [result, setResult] = useState<BillingResult | null>(null);
  const [problem, setProblem] = useState<'not_found' | null>(id ? null : 'not_found');
  const [round, setRound] = useState(0);
  const [asking, setAsking] = useState(true);
  const signedIn = !!user;

  useEffect(() => {
    if (!signedIn || !id) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async (left: number) => {
      let next: BillingResult | null = null;
      try {
        next = await readPayment(id);
        if (alive) setResult(next);
      } catch (err) {
        if (err instanceof BillingRefused && [400, 403, 404].includes(err.status)) { if (alive) { setProblem('not_found'); setAsking(false); } return; }
      }
      if (!alive) return;
      if (resultView(next) === 'checking' && left > 1) timer = setTimeout(() => void ask(left - 1), EVERY_MS);
      else setAsking(false);
    };
    setAsking(true);
    void ask(TIMES);
    return () => { alive = false; clearTimeout(timer); };
  }, [signedIn, id, round]);

  const open = useCallback((path: string) => window.location.assign(path), []);
  const day = (iso: string) => new Date(iso).toLocaleDateString(localeOf(i18n.language), { dateStyle: 'long' });
  const frame = (children: React.ReactNode) => (
    <main className="flex min-h-screen items-center justify-center bg-surface-muted p-4">
      <div className="w-full max-w-lg space-y-5 rounded-3xl border border-border bg-surface p-6 text-center shadow-sm sm:p-10">{children}</div>
    </main>
  );

  if (!signedIn) return frame(<>
    <h1 className="text-2xl font-black text-content">{t('billing.result.sign_in_title')}</h1>
    <p className="text-sm font-bold text-content-muted">{t('billing.result.sign_in_text')}</p>
    <Button onClick={() => open('/login')} className="w-full">{t('billing.result.sign_in')}</Button>
  </>);
  if (problem) return frame(<>
    <h1 className="text-2xl font-black text-content">{t('billing.result.not_found_title')}</h1>
    <p className="text-sm font-bold text-content-muted">{t('billing.result.not_found_text')}</p>
    <Button onClick={() => open('/settings?tab=billing')} className="w-full">{t('billing.result.back')}</Button>
  </>);

  const view = resultView(result);
  const { icon: Mark, color } = LOOK[view];
  const rows: [string, React.ReactNode][] = view === 'paid' && result ? [
    [t('billing.receipt.number'), result.receiptNumber],
    [t('billing.receipt.total'), <PriceDisplay key="amount" amount={result.amount} />],
    [t('billing.receipt.date'), result.paidAt && day(result.paidAt)],
    [t('billing.result.until'), result.periodEnd && day(result.periodEnd)],
  ] : [];
  return frame(
    <div data-billing-result={view} className="space-y-5">
      <Mark size={56} aria-hidden="true" className={`mx-auto ${color}`} />
      <div role="status" className="space-y-2">
        <h1 className="text-2xl font-black text-content">{t(`billing.result.${view}_title`)}</h1>
        <p className="text-sm font-bold leading-relaxed text-content-muted">{t(`billing.result.${view}_text`)}</p>
      </div>
      {rows.length > 0 && (
        <dl className="divide-y divide-border rounded-2xl border border-border px-4 text-sm">
          {rows.filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 py-3"><dt className="font-bold text-content-muted">{k}</dt><dd className="font-black text-content">{v}</dd></div>
          ))}
        </dl>
      )}
      <div className="space-y-3">
        {view === 'paid' && <Button onClick={() => open('/')} className="w-full">{t('billing.result.open_app')}</Button>}
        {view === 'checking' && <Button onClick={() => setRound((n) => n + 1)} loading={asking} className="w-full">{t('billing.result.check_again')}</Button>}
        {view === 'not_done' && result?.payUrl && <Button onClick={() => open(result.payUrl!)} className="w-full">{t('billing.result.try_again')}</Button>}
        {view !== 'paid' && <Button variant="secondary" onClick={() => open('/settings?tab=billing')} className="w-full">{t('billing.result.back')}</Button>}
      </div>
    </div>,
  );
}
