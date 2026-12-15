import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Pencil } from 'lucide-react';
import { ownMessageOr } from '../../../lib/userFacingError';
import { saveTenantFields, type TenantRow } from './tenantPageData';

export interface EditableFieldProps {
  tenantId: string;
  /** The column, as admin_update_tenant_profile knows it. */
  field: string;
  label: string;
  value: string | null | undefined;
  type?: 'text' | 'tel';
  /** Why this role may not change it; null when it may. */
  lockedReason: string | null;
  onSaved: (row: TenantRow) => void;
}

/**
 * seen-admin-tenant-page-task.md: a value, then «تعديل», then a field with «حفظ» and «إلغاء». One
 * field saved at a time; the database checks it and its refusal shows under the field.
 */
export default function EditableField({ tenantId, field, label, value, type = 'text', lockedReason, onSaved }: EditableFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = value && String(value).trim() ? value : '—';

  const cancel = () => {
    setDraft(value ?? '');
    setError(null);
    setEditing(false);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.trim() === (value ?? '').trim()) {
      cancel();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const row = await saveTenantFields(tenantId, { [field]: draft.trim() });
      onSaved(row);
      setEditing(false);
    } catch (err) {
      setError(ownMessageOr(err, t('saas.tenant_page.save_failed')));
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={save} className="py-3 space-y-2" data-field={field}>
        <label htmlFor={`${id}-input`} className="block text-sm font-bold text-content-muted">{label}</label>
        <input
          id={`${id}-input`}
          type={type}
          dir={type === 'tel' ? 'ltr' : undefined}
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="w-full h-11 rounded-xl border border-border bg-surface px-3 text-base font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30 aria-[invalid=true]:border-danger"
        />
        {error && <p id={`${id}-error`} role="alert" className="text-sm font-bold text-danger">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-black disabled:opacity-50">
            {t('saas.tenant_page.save')}
          </button>
          <button type="button" onClick={cancel} disabled={saving} className="h-10 px-5 rounded-xl border border-border bg-surface-muted text-sm font-bold">
            {t('saas.tenant_page.cancel')}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="py-3 flex items-start justify-between gap-3" data-field={field}>
      <div className="min-w-0" aria-describedby={lockedReason ? `${id}-why` : undefined}>
        <p className="text-sm font-bold text-content-muted">{label}</p>
        <p className="text-base font-bold text-content break-words" dir={type === 'tel' ? 'ltr' : undefined}>{shown}</p>
        {lockedReason && (
          <p id={`${id}-why`} className="mt-1 text-sm font-bold text-content-muted flex items-center gap-1">
            <Lock size={12} aria-hidden />
            {lockedReason}
          </p>
        )}
      </div>
      {!lockedReason && (
        <button
          type="button"
          onClick={() => { setDraft(value ?? ''); setEditing(true); }}
          className="shrink-0 h-9 px-3 rounded-lg border border-border text-sm font-bold text-content hover:bg-surface-muted flex items-center gap-1.5"
        >
          <Pencil size={14} aria-hidden />
          {t('saas.tenant_page.edit')}
          <span className="sr-only"> {label}</span>
        </button>
      )}
    </div>
  );
}
