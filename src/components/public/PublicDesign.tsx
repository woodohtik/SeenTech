import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PublicLanguageSwitch from './PublicLanguageSwitch';
import { useDirection } from '../../lib/direction';
import { apiUrl } from '../../lib/apiBase';
import { ownMessageOr } from '../../lib/userFacingError';
import { customerColors as c, customerFont, customerRadius } from '../../lib/customerAppTheme';

/**
 * The design approval link (seen-open-verticals-task.md, wave 3, item 5):
 * /d/:token. The design and the logo the shop sent; the customer approves it,
 * or asks for a change with a note, with their name. Served by
 * GET / POST /api/public/design/:token (rate-limited, the server's only).
 */
interface DesignView {
  shop: { name: string; logo_url: string | null };
  order: { number: number; customer_name: string };
  images: string[];
  status: 'pending' | 'approved' | 'change_requested';
  responded_name: string | null;
  note: string | null;
}

export default function PublicDesign({ token }: { token: string }) {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const [view, setView] = useState<DesignView | null>(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<'approve' | 'request_change'>('approve');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await fetch(apiUrl(`/api/public/design/${token}`));
      if (!r.ok) throw new Error(String(r.status));
      setView((await r.json()) as DesignView);
    } catch { setFailed(true); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const send = async () => {
    if (sending) return;
    setSending(true);
    setError('');
    try {
      const r = await fetch(apiUrl(`/api/public/design/${token}/respond`), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: mode, name, note }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) { setError(ownMessageOr({ code: body?.code, message: body?.error }, t('public_design.failed'), { where: 'public_design.respond', silent: true })); return; }
      await load();
    } catch { setError(t('public_design.failed')); } finally { setSending(false); }
  };

  const page: React.CSSProperties = { minHeight: '100dvh', background: c.bg, color: c.text, fontFamily: customerFont.body, padding: '24px 16px' };
  const card: React.CSSProperties = { maxWidth: 640, margin: '0 auto', background: c.surface, borderRadius: customerRadius.card, padding: 20, boxShadow: c.shadow };
  const input: React.CSSProperties = { width: '100%', minHeight: 48, padding: '0 12px', borderRadius: customerRadius.sm, border: `1px solid ${c.border}`, background: c.surface, color: c.text, fontSize: 16, boxSizing: 'border-box' };
  const btn = (primary: boolean, on = false): React.CSSProperties => ({
    minHeight: 48, padding: '0 20px', borderRadius: customerRadius.sm, border: primary ? 'none' : `2px solid ${on ? c.navy : c.border}`,
    background: primary ? c.navy : c.surface, color: primary ? '#fff' : c.text, fontWeight: 700, fontSize: 16, cursor: 'pointer',
  });

  if (failed) return <div dir={dir} style={page}><div style={card}><p style={{ fontSize: 16 }}>{t('public_design.not_found')}</p></div></div>;
  if (!view) return <div dir={dir} style={page}><div style={card}><p style={{ fontSize: 16, color: c.textMuted }}>{t('public_design.loading')}</p></div></div>;

  return (
    <div dir={dir} style={page}>
      <main style={card} data-testid="public-design">
        <PublicLanguageSwitch className="mb-3" />
        <header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          {view.shop.logo_url && <img src={view.shop.logo_url} alt="" style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'cover' }} />}
          <div>
            <h1 style={{ fontFamily: customerFont.display, fontSize: 22, margin: 0 }}>{view.shop.name}</h1>
            <p style={{ margin: 0, color: c.textMuted, fontSize: 15 }}>{t('public_design.title', { n: view.order.number })}</p>
          </div>
        </header>
        <p style={{ fontSize: 16, margin: '0 0 12px' }}>{t('public_design.intro', { name: view.order.customer_name })}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10, marginBottom: 16 }}>
          {view.images.map((src) => <img key={src} src={src} alt={t('public_design.image')} style={{ width: '100%', borderRadius: 12, border: `1px solid ${c.border}` }} referrerPolicy="no-referrer" />)}
        </div>
        {view.status === 'approved' ? (
          <p role="status" data-testid="design-answered" style={{ fontSize: 16, fontWeight: 700, background: c.successBg, color: c.successText, padding: 12, borderRadius: 10 }}>
            {t('public_design.approved', { name: view.responded_name || '' })}
          </p>
        ) : (
          <section>
            {view.status === 'change_requested' && (
              <p role="status" style={{ fontSize: 15, background: c.surfaceMuted, padding: 12, borderRadius: 10, marginBottom: 12 }}>{t('public_design.change_sent')}</p>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }} role="group" aria-label={t('public_design.your_answer')}>
              {(['approve', 'request_change'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} style={btn(false, mode === m)}>{t(`public_design.mode.${m}`)}</button>
              ))}
            </div>
            <label htmlFor="pd-name" style={{ display: 'block', fontWeight: 700, fontSize: 16, marginBottom: 6 }}>{t('public_design.your_name')}</label>
            <input id="pd-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} style={{ ...input, marginBottom: 12 }} />
            {mode === 'request_change' && (
              <>
                <label htmlFor="pd-note" style={{ display: 'block', fontWeight: 700, fontSize: 16, marginBottom: 6 }}>{t('public_design.change_note')}</label>
                <textarea id="pd-note" value={note} maxLength={1000} rows={3} onChange={(e) => setNote(e.target.value)} style={{ ...input, padding: 12, marginBottom: 12 }} />
              </>
            )}
            {error && <p role="alert" style={{ color: c.dangerText, background: c.dangerBg, padding: 10, borderRadius: 10, fontSize: 15 }}>{error}</p>}
            <button type="button" onClick={() => void send()} disabled={sending || name.trim().length < 2 || (mode === 'request_change' && !note.trim())}
              style={{ ...btn(true), width: '100%', opacity: sending ? 0.6 : 1 }}>{t(`public_design.send.${mode}`)}</button>
          </section>
        )}
      </main>
    </div>
  );
}
