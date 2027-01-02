import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, X } from 'lucide-react';
import type { BankTransferSettings } from '../../services/bankTransferService';
import { Button } from '../ui/Button';
import { FormField } from '../ui/FormField';
import BankTransferBox from './BankTransferBox';
import type { TransferRequest } from './useTransferRequest';

const FIELD = 'h-12 w-full min-w-0 rounded-lg border border-border bg-surface px-3.5 text-lg text-content focus:border-brand focus:outline-2 focus:outline-brand/40';

/** The bank transfer's own part of the pay page: the account, the proof, the reference, the coupon and a note. */
export default function TransferFields({ bank, transfer }: { bank: BankTransferSettings | null; transfer: TransferRequest }) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const optional = (label: string) => <>{label} <span className="font-normal text-content-muted">{t('billing.pay.optional')}</span></>;
  const { proof } = transfer;
  return (
    <>
      <BankTransferBox bank={bank} />

      <div className="flex flex-col gap-2">
        <span id="proof-label" className="text-base font-bold text-content">{t('billing.pay.proof')}</span>
        <input ref={fileRef} type="file" accept="image/*,application/pdf" className="hidden" aria-labelledby="proof-label"
          onChange={(e) => { transfer.attach(e.target.files?.[0]); e.target.value = ''; }} />
        {proof ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted p-3">
            <span className="flex min-w-0 items-center gap-3">
              {proof.type.startsWith('image/') ? <img src={proof.url} alt="" className="size-12 shrink-0 rounded-md object-cover" /> : <FileText size={24} className="shrink-0 text-brand" aria-hidden="true" />}
              <span className="truncate text-base font-medium text-content">{proof.name}</span>
            </span>
            <button type="button" onClick={transfer.removeProof} aria-label={t('billing.modal_proof_delete')} className="flex size-11 shrink-0 cursor-pointer items-center justify-center text-danger"><X size={20} aria-hidden="true" /></button>
          </div>
        ) : (
          <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center border border-dashed border-content-muted bg-surface-muted px-4 py-2 text-lg font-semibold text-brand">
            {t('billing.pay.proof_attach')}
            <span className="text-base font-normal text-content-muted">{t('billing.modal_proof_hint')}</span>
          </button>
        )}
      </div>

      <FormField label={optional(t('billing.pay.reference'))}>
        {(id) => <input id={id} type="text" dir="ltr" className={FIELD} value={transfer.reference} onChange={(e) => transfer.setReference(e.target.value)} />}
      </FormField>

      <FormField label={optional(t('billing.pay.coupon'))} error={transfer.couponError} help={transfer.coupon ? <span role="status" className="font-medium text-success">{t('billing.modal_coupon_applied')}</span> : undefined}>
        {(id, describedBy) => (
          <div className="flex gap-2">
            <input id={id} aria-describedby={describedBy} type="text" dir="ltr" className={FIELD} value={transfer.code} onChange={(e) => transfer.setCode(e.target.value)}
              // Enter here checks the coupon, so its price is seen before the request is sent.
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void transfer.checkCoupon(); } }} />
            <Button variant="secondary" className="shrink-0" disabled={!transfer.code.trim()} loading={transfer.checking} onClick={() => void transfer.checkCoupon()} type="button">{t('billing.modal_coupon_check')}</Button>
          </div>
        )}
      </FormField>

      <FormField label={optional(t('billing.pay.notes'))}>
        {(id) => <textarea id={id} rows={2} className={`${FIELD} h-auto resize-none py-3`} value={transfer.notes} onChange={(e) => transfer.setNotes(e.target.value)} />}
      </FormField>
    </>
  );
}
