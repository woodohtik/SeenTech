import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Headphones, LogIn } from 'lucide-react';
import { localeOf } from '../../../../lib/direction';
import { ownMessageOr } from '../../../../lib/userFacingError';
import { platformCan, whyNotKey } from '../../../../shared/platformPermissions';
import GuardedButton from '../GuardedButton';
import { addTenantNote, tenantKeys, useTenantNotes, useTenantSection, type TenantPageData } from '../tenantPageData';
import type { useTenantActions } from '../useTenantActions';
import { SectionState } from './SectionState';

interface Session { name: string | null; role: string | null; access: string | null; started_at: string; ended_at: string | null; minutes: number | null }

const NOTE_MAX = 2000;

/** «الدعم»: entering the shop, past support sessions, and the platform team's notes on the shop. */
export default function SupportTab({ page, actions }: { page: TenantPageData; actions: ReturnType<typeof useTenantActions> }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const id = page.tenant.id;
  const sessions = useTenantSection<{ sessions: Session[] }>(id, 'support');
  const notes = useTenantNotes(id);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const when = (iso: string) => new Date(iso).toLocaleString(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' });
  const canSupport = platformCan(page.role, 'support_login');

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await addTenantNote(id, draft.trim());
      setDraft('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: tenantKeys.notes(id) }),
        qc.invalidateQueries({ queryKey: ['admin', 'tenant', id, 'timeline'] }),
      ]);
    } catch (err) {
      setError(ownMessageOr(err, t('saas.tenant_page.save_failed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-4 main-1024:grid-cols-2">
      <div className="space-y-4">
        <section className="bg-surface rounded-2xl border border-border p-5">
          <h2 className="text-base font-black text-content">{t('saas.tenant_page.support.enter')}</h2>
          <p className="text-sm font-bold text-content-muted mt-1">{t('saas.tenant_page.support.enter_note')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <GuardedButton allowed={canSupport} reason={t(whyNotKey('support_login'))} onClick={actions.askShop} busy={actions.busy === 'support'} tone="primary" icon={<Headphones size={16} aria-hidden />}>
              {t('saas.tenant_page.actions.ask_shop')}
            </GuardedButton>
            <GuardedButton allowed={canSupport} reason={t(whyNotKey('support_login'))} onClick={actions.enterDirect} icon={<LogIn size={16} aria-hidden />}>
              {t('saas.tenant_page.actions.enter_direct')}
            </GuardedButton>
          </div>
        </section>
        <section className="bg-surface rounded-2xl border border-border p-5" data-support-sessions>
          <h2 className="text-base font-black text-content">{t('saas.tenant_page.support.sessions')}</h2>
          <SectionState q={sessions} empty={!sessions.data?.sessions.length} emptyText={t('saas.tenant_page.support.no_sessions')}>
            <ul className="mt-2 divide-y divide-border">
              {sessions.data?.sessions.map((s, i) => (
                <li key={`${s.started_at}-${i}`} className="py-2.5 text-sm">
                  <p className="font-black text-content">
                    {s.name || '—'}{s.role ? ` (${t(`saas.console.roles.${s.role}`, { defaultValue: s.role })})` : ''}
                  </p>
                  <p className="font-bold text-content-muted">
                    {when(s.started_at)} · {t(`saas.tenant_page.support.access.${s.access || 'stealth'}`, { defaultValue: s.access || '' })}
                    {s.minutes != null && ` · ${t('saas.tenant_page.minutes', { count: Number(s.minutes) })}`}
                  </p>
                </li>
              ))}
            </ul>
          </SectionState>
        </section>
      </div>

      <section className="bg-surface rounded-2xl border border-border p-5" data-notes>
        <h2 className="text-base font-black text-content">{t('saas.tenant_page.notes.title')}</h2>
        <form onSubmit={add} className="mt-3 space-y-2">
          <label htmlFor="tenant-note" className="sr-only">{t('saas.tenant_page.notes.label')}</label>
          <textarea
            id="tenant-note"
            value={draft}
            maxLength={NOTE_MAX}
            rows={3}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t('saas.tenant_page.notes.placeholder')}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'tenant-note-error' : undefined}
            className="w-full rounded-xl border border-border bg-surface p-3 text-base font-bold text-content focus:outline-none focus:ring-2 focus:ring-brand/30"
          />
          {error && <p id="tenant-note-error" role="alert" className="text-sm font-bold text-danger">{error}</p>}
          <button type="submit" disabled={saving || !draft.trim()} className="h-10 px-5 rounded-xl bg-brand text-white text-sm font-black disabled:opacity-50">
            {t('saas.tenant_page.notes.add')}
          </button>
        </form>
        <SectionState q={notes} empty={!notes.data?.length} emptyText={t('saas.tenant_page.notes.empty')}>
          <ul className="mt-3 divide-y divide-border">
            {notes.data?.map((n) => (
              <li key={n.id} className="py-2.5">
                <p className="text-sm font-bold text-content whitespace-pre-wrap break-words">{n.body}</p>
                <p className="text-sm font-bold text-content-muted mt-1">{n.author_name || '—'} · {when(n.created_at)}</p>
              </li>
            ))}
          </ul>
        </SectionState>
      </section>
    </div>
  );
}
