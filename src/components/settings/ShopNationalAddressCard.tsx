import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Landmark } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { IconInput } from '../ui/IconInput';
import { NationalAddressFields } from '../customers/NationalAddressFields';
import { cleanNationalAddress, nationalAddressFrom, type NationalAddressForm } from '../../shared/nationalAddress';
import { isValidSaudiIban, isValidSaudiVat, normalizeIban } from '../../shared/vat';

/**
 * seen-b2b-tax-invoice-official-task.md, phase 1 item 3: «الإعدادات ← الملف الشخصي»
 * holds the shop's national address and (optional, Q4) its bank and IBAN, for
 * the tax invoice for businesses; and a red warning when the saved VAT number
 * is not 15 digits starting and ending with 3. Its own card and its own save,
 * beside the profile form.
 */
export default function ShopNationalAddressCard({ tenantId, canEdit }: { tenantId: string; canEdit: boolean }) {
  const { t } = useTranslation();
  const [address, setAddress] = useState<NationalAddressForm | null>(null);
  const [iban, setIban] = useState('');
  const [bankName, setBankName] = useState('');
  const [vat, setVat] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  useEffect(() => {
    let live = true;
    void supabase.from('tenants').select('national_address, iban, bank_name, address, city, postal_code, vat_number').eq('id', tenantId).maybeSingle()
      .then(({ data }) => {
        if (!live || !data) return;
        setAddress(nationalAddressFrom(data.national_address, { address: data.address, city: data.city, postalCode: data.postal_code }));
        setIban(data.iban || '');
        setBankName(data.bank_name || '');
        setVat(data.vat_number || '');
      });
    return () => { live = false; };
  }, [tenantId]);

  if (!address) return null;
  const ibanError = iban.trim() !== '' && !isValidSaudiIban(iban);

  const save = async () => {
    if (ibanError) return;
    setState('saving');
    const { error } = await supabase.from('tenants').update({
      national_address: cleanNationalAddress(address),
      iban: normalizeIban(iban) || null,
      bank_name: bankName.trim() || null,
    }).eq('id', tenantId);
    setState(error ? 'failed' : 'saved');
  };

  return (
    <section aria-labelledby="shop-national-address-title" data-shop-national-address=""
      className="bg-surface p-4 main-640:p-6 main-900:p-8 rounded-2xl main-900:rounded-3xl border border-border space-y-5 w-full">
      <header>
        <h3 id="shop-national-address-title" className="text-lg font-black text-content">{t('settings_page.b2b.title')}</h3>
        <p className="text-sm text-content-muted">{t('settings_page.b2b.subtitle')}</p>
      </header>

      {vat && !isValidSaudiVat(vat) && (
        <p role="alert" data-vat-invalid="" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm font-bold text-danger">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{t('settings_page.b2b.vat_invalid', { vat })}</span>
        </p>
      )}

      <NationalAddressFields value={address} onChange={(next) => { setAddress(next); setState('idle'); }} idPrefix="shop-address" disabled={!canEdit} />

      <div className="grid grid-cols-1 main-640:grid-cols-2 gap-3">
        <IconInput id="shop-bank-name" label={t('settings_page.b2b.bank_name')} value={bankName} disabled={!canEdit}
          onChange={(e) => { setBankName(e.target.value); setState('idle'); }} startIcon={Landmark} />
        <IconInput id="shop-iban" label={t('settings_page.b2b.iban')} value={iban} disabled={!canEdit} dir="ltr" maxLength={29}
          placeholder="SA00 0000 0000 0000 0000 0000" onChange={(e) => { setIban(e.target.value.toUpperCase()); setState('idle'); }}
          error={ibanError ? t('settings_page.b2b.iban_invalid') : undefined} />
      </div>
      <p className="text-sm text-content-muted">{t('settings_page.b2b.iban_hint')}</p>

      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {state === 'saved' && <span role="status" className="flex items-center gap-1.5 text-sm font-bold text-success"><CheckCircle2 size={16} aria-hidden="true" />{t('settings_page.b2b.saved')}</span>}
          {state === 'failed' && <span role="alert" className="text-sm font-bold text-danger">{t('settings_page.b2b.save_failed')}</span>}
          <button type="button" onClick={() => void save()} disabled={state === 'saving' || ibanError} data-save-shop-address=""
            className="min-h-11 rounded-xl bg-brand px-6 text-sm font-black text-white hover:bg-brand/90 disabled:opacity-50">
            {t('settings_page.b2b.save')}
          </button>
        </div>
      )}
    </section>
  );
}
