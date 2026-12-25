import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Trash2 } from 'lucide-react';
import { SmartSelect } from '../../../ui/SmartSelect';
import { formatNationalAddress } from '../../../../shared/nationalAddress';
import { ownMessageOr } from '../../../../lib/userFacingError';
import { useToast } from '../../../../contexts/ToastContext';
import { capOfField, platformCan, whyNotKey, type PlatformCap } from '../../../../shared/platformPermissions';
import EditableField from '../EditableField';
import GuardedButton from '../GuardedButton';
import NationalAddressField from '../NationalAddressField';
import { saveTenantFields, type TenantPageData, type TenantRow } from '../tenantPageData';
import type { useTenantActions } from '../useTenantActions';

export interface DataTabProps {
  page: TenantPageData;
  actions: ReturnType<typeof useTenantActions>;
  verticals: { key: string; name: string }[];
  onSaved: (row: TenantRow) => void;
}

function Card({ title, children, danger }: { title: string; children: React.ReactNode; danger?: boolean }) {
  return (
    <section className={`bg-surface rounded-2xl border p-5 ${danger ? 'border-danger/30' : 'border-border'}`}>
      <h2 className={`text-base font-black ${danger ? 'text-danger' : 'text-content'}`}>{title}</h2>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

function Toggle({ label, checked, lockedReason, onChange, busy }: { label: string; checked: boolean; lockedReason: string | null; onChange: (v: boolean) => void; busy: boolean }) {
  const id = React.useId();
  return (
    <div className="py-3 flex items-center justify-between gap-3">
      <div>
        <label htmlFor={id} className="text-sm font-bold text-content">{label}</label>
        {lockedReason && <p id={`${id}-why`} className="text-sm font-bold text-content-muted">{lockedReason}</p>}
      </div>
      <input id={id} type="checkbox" role="switch" checked={checked} disabled={!!lockedReason || busy}
        aria-describedby={lockedReason ? `${id}-why` : undefined}
        onChange={(e) => onChange(e.target.checked)} className="size-5 accent-[var(--brand)] disabled:opacity-50" />
    </div>
  );
}

/** «البيانات»: the shop's details, field by field, as far as the role goes; and the danger zone. */
export default function DataTab({ page, actions, verticals, onSaved }: DataTabProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const tn = page.tenant;
  const allowed = new Set(page.fields);
  const lock = (field: string) => (allowed.has(field) ? null : t(whyNotKey(capOfField(field) ?? 'edit_profile')));
  const can = (cap: PlatformCap) => platformCan(page.role, cap);
  const why = (cap: PlatformCap) => t(whyNotKey(cap));
  const field = (name: keyof TenantRow, type: 'text' | 'tel' = 'text') => (
    <EditableField key={name} tenantId={tn.id} field={name} label={t(`saas.tenant_page.fields.${name}`)} type={type}
      value={tn[name] as string | null} lockedReason={lock(name)} onSaved={onSaved} />
  );
  const toggle = async (name: 'assistant_enabled' | 'is_test' | 'is_showcase', value: boolean) => {
    setBusy(name);
    try {
      onSaved(await saveTenantFields(tn.id, { [name]: value }));
    } catch (err) {
      toast.error(ownMessageOr(err, t('saas.tenant_page.save_failed')));
    } finally {
      setBusy(null);
    }
  };
  const verticalName = (key?: string | null) => verticals.find((v) => v.key === (key || 'mens_tailoring'))?.name || key || '';

  return (
    <div className="grid gap-4 main-1024:grid-cols-2" data-tab-data>
      <Card title={t('saas.tenant_page.data.contact')}>
        {field('name')}
        {field('phone', 'tel')}
        {field('city')}
        {field('address')}
        <div className="py-3" aria-describedby="owner-email-why">
          <p className="text-sm font-bold text-content-muted">{t('saas.tenant_page.fields.owner_email')}</p>
          <p className="text-base font-bold text-content break-all" dir="ltr">{tn.owner_email || '—'}</p>
          <p id="owner-email-why" className="mt-1 text-sm font-bold text-content-muted">{t('saas.tenant_page.why.owner_email')}</p>
        </div>
      </Card>

      <Card title={t('saas.tenant_page.data.legal')}>
        {field('vat_number', 'tel')}
        {field('commercial_register', 'tel')}
        <NationalAddressField tenantId={tn.id} value={tn.national_address ?? null} shown={formatNationalAddress(tn.national_address)} lockedReason={lock('national_address')} onSaved={onSaved} />
      </Card>

      <Card title={t('saas.tenant_page.data.platform')}>
        <div className="py-3">
          <p className="text-sm font-bold text-content-muted mb-1">{t('saas.tenant_page.fields.vertical')}</p>
          {can('vertical') ? (
            <SmartSelect value={tn.vertical || 'mens_tailoring'} disabled={actions.busy === 'vertical'}
              onChange={(next) => void actions.changeVertical(next, { from: verticalName(tn.vertical), to: verticalName(next) })}
              options={verticals.map((v) => ({ value: v.key, label: v.name }))} className="w-full rounded-xl" />
          ) : (
            <>
              <p className="text-base font-bold text-content">{verticalName(tn.vertical)}</p>
              <p className="mt-1 text-sm font-bold text-content-muted">{why('vertical')}</p>
            </>
          )}
        </div>
        <Toggle label={t('saas.tenant_page.fields.assistant_enabled')} checked={tn.assistant_enabled !== false} lockedReason={lock('assistant_enabled')}
          busy={busy === 'assistant_enabled'} onChange={(v) => void toggle('assistant_enabled', v)} />
        <Toggle label={t('saas.tenant_page.fields.is_test')} checked={tn.is_test === true} lockedReason={lock('is_test')}
          busy={busy === 'is_test'} onChange={(v) => void toggle('is_test', v)} />
        {/* seen-showcase-shop-task.md: a test shop shown to customers; hides the trial and test tools in the shop. */}
        {tn.is_test === true && (
          <Toggle label={t('saas.tenant_page.fields.is_showcase')} checked={tn.is_showcase === true} lockedReason={lock('is_showcase')}
            busy={busy === 'is_showcase'} onChange={(v) => void toggle('is_showcase', v)} />
        )}
      </Card>

      <Card title={t('saas.tenant_page.data.danger')} danger>
        <div className="py-3 flex flex-wrap gap-2">
          <GuardedButton allowed={can('disable')} reason={why('disable')} onClick={actions.toggleStatus} busy={actions.busy === 'status'} tone={actions.isActive ? 'danger' : 'default'}>
            {actions.isActive ? t('saas.tenant_page.actions.disable') : t('saas.tenant_page.actions.enable')}
          </GuardedButton>
          <GuardedButton allowed={can('export')} reason={why('export')} onClick={actions.exportData} busy={actions.busy === 'export'} icon={<Download size={16} aria-hidden />}>
            {t('saas.tenant_page.actions.export')}
          </GuardedButton>
          <GuardedButton allowed={can('trash')} reason={why('trash')} onClick={actions.trash} busy={actions.busy === 'trash'} tone="danger" icon={<Trash2 size={16} aria-hidden />}>
            {t('saas.tenant_page.actions.trash')}
          </GuardedButton>
        </div>
      </Card>
    </div>
  );
}
