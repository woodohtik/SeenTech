import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BUSINESS_INFO } from '../../constants/businessInfo';
import { useAuth } from '../../contexts/AuthContext';
import { BillingRefused, readPayment, type BillingResult } from '../../services/billingService';
import { useToast } from '../../contexts/ToastContext';
import { localeOf } from '../../lib/direction';
import { openWhatsApp } from '../../utils/whatsapp';
import { StateActions, StateBar, StateButton, StatePill, StateText, StateTitle } from '../state/StateParts';
import { STATE_LINK, StatePrice, StateSlip } from '../state/StateFigures';
import StateScreen from '../state/StateScreen';
import { openInvoice } from './subscriptionInvoice';
import { useInvoice } from './useInvoice';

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

const TONE = { paid: 'ok', checking: 'wait', held: 'wait', refunded: 'off', not_done: 'bad' } as const;

/**
 * /billing/result (seen-moyasar-payments-task.md, phase 4): where Moyasar sends the shop back. It asks the server,
 * which asks Moyasar -- the address's own words (status=paid) are not read. Outside the app's lock and PIN screens,
 * so a locked shop sees it too. The shopfront says it with the words (seen-state-screens-task.md): the lock falls while
 * we ask, and the door opens when the year is given -- the words and the buttons never wait for it.
 */
export default function BillingResultPage() {
  const { t, i18n } = useTranslation();
  const [params] = useSearchParams();
  const id = params.get('ref') || '';
  const { user, currentUserStaff } = useAuth();
  const { error: toastError } = useToast();
  const shopName = (currentUserStaff as { tenant?: { name?: string | null } } | null | undefined)?.tenant?.name ?? undefined;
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
  const invoice = useInvoice(result && resultView(result) === 'paid' ? result.receiptNumber : null);

  if (!signedIn) return (
    <StateScreen scene="account">
      <StateTitle>{t('billing.result.sign_in_title')}</StateTitle>
      <StateText>{t('billing.result.sign_in_text')}</StateText>
      <StateActions><StateButton main onClick={() => open('/login')}>{t('billing.result.sign_in')}</StateButton></StateActions>
    </StateScreen>
  );
  if (problem) return (
    <StateScreen scene="account">
      <StatePill tone="wait">{t('billing.result.not_found_pill')}</StatePill>
      <StateTitle>{t('billing.result.not_found_title')}</StateTitle>
      <StateText>{t('billing.result.not_found_text')}</StateText>
      <StateActions><StateButton main onClick={() => open('/settings?tab=billing')}>{t('billing.result.back')}</StateButton></StateActions>
    </StateScreen>
  );

  const view = resultView(result);
  const rows: [string, React.ReactNode][] = view === 'paid' && result ? [
    [t('billing.receipt.number'), result.receiptNumber && <bdi dir="ltr">{result.receiptNumber}</bdi>],
    [t('billing.receipt.total'), <StatePrice key="amount" amount={result.amount} className="gap-1.5" sign="h-4" />],
    [t('billing.result.until'), result.periodEnd && day(result.periodEnd)],
  ] : [];
  const support = () => { openWhatsApp({ phone: BUSINESS_INFO.supportPhone, message: '', kind: 'internal' }); };
  const back = () => open('/settings?tab=billing');
  const print = () => { if (invoice && !openInvoice(invoice, shopName ?? '', i18n.language, t)) toastError(t('billing.receipt.popup_blocked')); };
  const say = {
    paid: { pill: t('billing.result.paid_title'), title: t('billing.result.paid_open'), text: t('billing.result.paid_text') },
    checking: { pill: t('billing.result.checking_pill'), title: t('billing.result.checking_title'), text: t('billing.result.checking_text') },
    held: { pill: t('billing.result.held_pill'), title: t('billing.result.held_title'), text: t('billing.result.held_text') },
    refunded: { pill: t('billing.result.refunded_pill'), title: t('billing.result.refunded_title'), text: t('billing.result.refunded_text') },
    not_done: { pill: t('billing.result.not_done_pill'), title: t('billing.result.not_done_title'), text: t('billing.result.not_done_text') },
  }[view];
  return (
    <StateScreen scene={view} shopName={shopName} role="status" data-billing-result={view}>
      <React.Fragment key={view}>
        <StatePill tone={TONE[view]}>{say.pill}</StatePill>
        <StateTitle>{say.title}</StateTitle>
        <StateText>{say.text}</StateText>
        {view === 'checking' && asking && <StateBar />}
        {view === 'paid' && <StateSlip rows={rows.filter(([, v]) => v)} />}
        <StateActions>
          {view === 'paid' && <StateButton main onClick={() => open('/')}>{t('billing.result.open_app')}</StateButton>}
          {view === 'paid' && invoice && <StateButton onClick={print}>{t('billing.result.print')}</StateButton>}
          {view === 'checking' && <StateButton onClick={() => setRound((n) => n + 1)}>{t('billing.result.check_again')}</StateButton>}
          {view === 'not_done' && result?.payUrl && <StateButton main onClick={() => open(result.payUrl!)}>{t('billing.result.try_again')}</StateButton>}
          {view === 'held' && <StateButton main onClick={support}>{t('subscription.lock_contact_support')}</StateButton>}
          {(view === 'not_done' || view === 'held' || view === 'refunded') && <StateButton main={view === 'refunded' || (view === 'not_done' && !result?.payUrl)} onClick={back}>{t('billing.result.back')}</StateButton>}
          {view === 'refunded' && <StateButton onClick={support}>{t('subscription.lock_contact_support')}</StateButton>}
          {view === 'checking' && <button type="button" className={`${STATE_LINK} self-start`} onClick={back}>{t('billing.result.back')}</button>}
        </StateActions>
      </React.Fragment>
    </StateScreen>
  );
}
