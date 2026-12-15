import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogFrame } from '../ui/DialogFrame';
import { Button } from '../ui/Button';
import { ownMessageOr } from '../../lib/userFacingError';
import { normalizeIban, validateWithdrawal } from './referralDashboardModel';
import { NumberField } from '../ui/NumberField';

/**
 * The transfer request (ui/DialogFrame -- the shared window: focus moves in,
 * Esc closes; ui/Modal left focus on its panel, outside the window the layout
 * guard measures): the beneficiary, the IBAN (left to right,
 * pasted with spaces is fine) and the amount, from the minimum to the
 * balance -- the database checks the same.
 */
export default function WithdrawModal({ isOpen, balance, minWithdrawal, onClose, onSubmit }: {
  isOpen: boolean;
  balance: number;
  minWithdrawal: number;
  onClose: () => void;
  onSubmit: (amount: number, iban: string, beneficiary: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [iban, setIban] = useState('');
  const [amount, setAmount] = useState<string>(String(balance));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const field = 'h-12 w-full rounded-xl border border-border bg-surface px-3 text-base text-content outline-none focus:border-brand';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    const problem = validateWithdrawal({ iban, name, amount: value, balance, min: minWithdrawal });
    if (problem) { setError(t(`referral_dashboard.${problem}`, { min: minWithdrawal, max: balance })); return; }
    setError('');
    setBusy(true);
    try {
      await onSubmit(value, normalizeIban(iban), name.trim());
    } catch (err) {
      setError(ownMessageOr(err, t('referral_dashboard.submit_failed')));
      setBusy(false);
    }
  };

  return (
    isOpen ? (
    <DialogFrame onClose={onClose} labelledBy="withdraw-title"
      overlayClassName="flex items-center justify-center p-4"
      panelClassName="w-full max-w-md rounded-2xl bg-surface p-5 space-y-4">
      <h2 id="withdraw-title" className="text-lg font-bold text-content">{t('referral_dashboard.withdraw_modal_title')}</h2>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-content-muted">{t('referral_dashboard.withdraw_modal_subtitle')}</p>
        <label className="block space-y-1 text-sm font-bold text-content">
          <span>{t('referral_dashboard.beneficiary_name')}</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="block space-y-1 text-sm font-bold text-content">
          <span>{t('referral_dashboard.iban')}</span>
          <input className={`${field} font-mono`} dir="ltr" value={iban} onChange={(e) => setIban(e.target.value)}
            placeholder="SA00 0000 0000 0000 0000 0000" inputMode="text" autoComplete="off" spellCheck={false} />
        </label>
        <label className="block space-y-1 text-sm font-bold text-content">
          <span>{t('referral_dashboard.amount_sar')}</span>
          <NumberField className={field} kind="money"
            value={amount === '' ? null : Number(amount)} onValueChange={(n) => setAmount(n === null ? '' : String(n))} />
        </label>
        {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
        <div className="flex flex-col gap-2 pt-1">
          <Button type="submit" loading={busy} disabled={busy} className="h-12 w-full">
            {busy ? t('referral_dashboard.sending') : t('referral_dashboard.send_request')}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} className="h-12 w-full">{t('common.cancel')}</Button>
        </div>
      </form>
    </DialogFrame>
    ) : null
  );
}
