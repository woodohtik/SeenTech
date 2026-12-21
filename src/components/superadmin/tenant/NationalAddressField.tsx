import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Pencil } from 'lucide-react';
import { ownMessageOr } from '../../../lib/userFacingError';
import { cleanNationalAddress, nationalAddressFrom, type NationalAddress, type NationalAddressForm } from '../../../shared/nationalAddress';
import { saveTenantFields, type TenantRow } from './tenantPageData';

const PARTS = ['building_number', 'street', 'district', 'city', 'postal_code', 'additional_number'] as const;

/** The national address, as one field of EditableField's kind: its parts edited together, saved as one. */
export default function NationalAddressField({ tenantId, value, shown, lockedReason, onSaved }: {
  tenantId: string;
  value: NationalAddress | null;
  shown: string;
  lockedReason: string | null;
  onSaved: (row: TenantRow) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState<NationalAddressForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = t('saas.tenant_page.fields.national_address');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await saveTenantFields(tenantId, { national_address: cleanNationalAddress(draft) }));
      setDraft(null);
    } catch (err) {
      setError(ownMessageOr(err, t('saas.tenant_page.save_failed')));
    } finally {
      setSaving(false);
    }
  };

  if (draft) {
    return (
      <form onSubmit={save} className="py-3 space-y-2" data-field="national_address">
        <p className="text-sm font-bold text-content-muted">{label}</p>
        <div className="grid grid-cols-2 gap-2">
          {PARTS.map((p) => (
            <label key={p} className="text-sm font-bold text-content-muted">
              {t(`national_address.${p}`)}
              <input value={draft[p] ?? ''} onChange={(e) => setDraft({ ...draft, [p]: e.target.value })}
                className="mt-1 w-full h-10 rounded-xl border border-border bg-surface px-3 text-sm font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30" />
            </label>
          ))}
        </div>
        {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-black disabled:opacity-50">{t('saas.tenant_page.save')}</button>
          <button type="button" onClick={() => { setDraft(null); setError(null); }} className="h-10 px-5 rounded-xl border border-border bg-surface-muted text-sm font-bold">{t('saas.tenant_page.cancel')}</button>
        </div>
      </form>
    );
  }

  return (
    <div className="py-3 flex items-start justify-between gap-3" data-field="national_address">
      <div className="min-w-0" aria-describedby={lockedReason ? `${id}-why` : undefined}>
        <p className="text-sm font-bold text-content-muted">{label}</p>
        <p className="text-base font-bold text-content break-words">{shown || '—'}</p>
        {lockedReason && (
          <p id={`${id}-why`} className="mt-1 text-sm font-bold text-content-muted flex items-center gap-1"><Lock size={12} aria-hidden />{lockedReason}</p>
        )}
      </div>
      {!lockedReason && (
        <button type="button" onClick={() => setDraft(nationalAddressFrom(value))}
          className="shrink-0 h-9 px-3 rounded-lg border border-border text-sm font-bold text-content hover:bg-surface-muted flex items-center gap-1.5">
          <Pencil size={14} aria-hidden />{t('saas.tenant_page.edit')}<span className="sr-only"> {label}</span>
        </button>
      )}
    </div>
  );
}
