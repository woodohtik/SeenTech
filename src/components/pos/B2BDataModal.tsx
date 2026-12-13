import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Dialog } from '@headlessui/react';
import { IconInput } from '../ui/IconInput';
import { NationalAddressFields } from '../customers/NationalAddressFields';
import { supabase } from '../../lib/supabase/client';
import { cleanNationalAddress, missingAddressParts, nationalAddressFrom } from '../../shared/nationalAddress';
import { isValidSaudiVat } from '../../shared/vat';
import { b2bSaleProblem, EMPTY_B2B, type B2BData } from './b2bBuyer';
import type { TFunction } from 'i18next';

/**
 * «أكمل بيانات المنشأة» (seen-b2b-tax-invoice-official-task.md, Q2 and Q5): the
 * business buyer's name, VAT number, CR and national address, required for a
 * tax invoice for a business. Saved on the chosen customer as well. A shop
 * whose own VAT number is wrong is told so, and the way out is always
 * «أصدر فاتورة مبسطة بدلها». (Was the name and VAT number only, moved from POS.tsx.)
 */
interface B2BDataModalProps {
  isB2bModalOpen: boolean;
  setIsB2bModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isRtl: boolean;
  t: TFunction<"translation", undefined>;
  b2bData: B2BData;
  setB2bData: React.Dispatch<React.SetStateAction<B2BData>>;
  setIsB2B: React.Dispatch<React.SetStateAction<boolean>>;
  /** The chosen customer: what is written here is saved on it too. */
  customerId?: string | null;
  tenantId?: string;
  /** The shop's own VAT number (Q5). */
  sellerTrn?: string;
}

export default function B2BDataModal({ isB2bModalOpen, setIsB2bModalOpen, isRtl, t, b2bData, setB2bData, setIsB2B, customerId, tenantId, sellerTrn }: B2BDataModalProps) {
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const address = b2bData.address ?? nationalAddressFrom(null);
  const problem = b2bSaleProblem(sellerTrn, { ...b2bData, address });
  const sellerProblem = problem === 'seller_vat';
  const close = () => { setTried(false); setIsB2bModalOpen(false); };

  const simplifiedInstead = () => {
    setIsB2B(false);
    setB2bData(EMPTY_B2B);
    close();
  };

  const saveAndContinue = async () => {
    setTried(true);
    if (problem) return;
    if (customerId && tenantId) {
      setSaving(true);
      // Kept on the customer for the next invoice; the sale goes ahead with what is here either way.
      await supabase.from('customers').update({
        company_name: b2bData.companyName.trim(), vat_number: b2bData.trn.trim(),
        cr_number: (b2bData.crNumber || '').trim() || null, national_address: cleanNationalAddress(address),
      }).eq('tenant_id', tenantId).eq('id', customerId);
      setSaving(false);
    }
    close();
  };

  return (
    <Dialog open={isB2bModalOpen} onClose={close} className="relative z-[100]" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" aria-hidden="true" />
      <div className="fixed inset-0 overflow-y-auto flex items-end main-640:items-center justify-center p-0 main-640:p-4">
        <Dialog.Panel data-b2b-window="" className="w-full max-w-lg bg-surface p-5 rounded-t-3xl main-640:rounded-2xl shadow-xl border border-border">
          <div className="flex justify-between items-center mb-4">
            <Dialog.Title className="text-xl font-bold text-content">{t('pos.b2b_complete_title')}</Dialog.Title>
            <button onClick={close} aria-label={t('common.close')} className="p-2 hover:bg-surface-muted rounded-full">
              <X size={20} />
            </button>
          </div>

          {sellerProblem ? (
            <p role="alert" data-b2b-seller-vat="" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm font-bold text-danger">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t('pos.b2b_seller_vat_required')}</span>
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-content-muted">{t('pos.b2b_complete_note')}</p>
              <IconInput id="b2b-company" label={`${t('pos.company_name')} *`} placeholder={t('pos.company_name_placeholder')} value={b2bData.companyName}
                onChange={e => setB2bData({ ...b2bData, companyName: e.target.value })}
                error={tried && problem === 'buyer_name' ? t('national_address.required') : undefined} />
              <div className="grid grid-cols-2 gap-3">
                <IconInput id="b2b-trn" label={`${t('pos.trn_label_clean')} *`} placeholder={t('common.trn_placeholder')} value={b2bData.trn}
                  inputMode="numeric" dir="ltr" maxLength={15}
                  onChange={e => setB2bData({ ...b2bData, trn: e.target.value.replace(/\D/g, '').slice(0, 15) })}
                  error={(tried || b2bData.trn.length === 15) && !isValidSaudiVat(b2bData.trn) ? t('validation.tax_number_format') : undefined} />
                <IconInput id="b2b-cr" label={t('customers.cr_number')} value={b2bData.crNumber || ''} inputMode="numeric" dir="ltr" maxLength={10}
                  onChange={e => setB2bData({ ...b2bData, crNumber: e.target.value.replace(/\D/g, '').slice(0, 10) })} />
              </div>
              <NationalAddressFields value={address} idPrefix="b2b-address" required
                missing={tried ? missingAddressParts(address) : []} onChange={(next) => setB2bData({ ...b2bData, address: next })} />
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            {!sellerProblem && (
              <button onClick={() => void saveAndContinue()} disabled={saving} data-b2b-continue=""
                className="flex-1 min-h-11 py-2.5 px-4 bg-brand text-white font-bold rounded-xl hover:bg-brand/90 transition-colors disabled:opacity-50">
                {t('pos.b2b_save_continue')}
              </button>
            )}
            <button onClick={simplifiedInstead} data-b2b-simplified=""
              className="flex-1 min-h-11 py-2.5 px-4 bg-surface-muted text-content font-bold rounded-xl hover:bg-border transition-colors">
              {t('pos.b2b_simplified_instead')}
            </button>
          </div>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}
