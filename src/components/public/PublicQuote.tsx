import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import PublicLanguageSwitch from './PublicLanguageSwitch';
import { useDirection } from '../../lib/direction';
import { apiUrl } from '../../lib/apiBase';
import { ownMessageOr } from '../../lib/userFacingError';
import { customerColors as c, customerFont, customerRadius } from '../../lib/customerAppTheme';
import { dateText } from '../../lib/dateText';
import { CurrencySymbol } from '../CurrencySymbol';

/**
 * The customer's quote (seen-open-verticals-task.md, shared item 3): /q/:token.
 * The shop's lines, each option with its total; the customer approves one
 * with their name, asks for a change, or declines. Served by
 * GET / POST /api/public/quote/:token (rate-limited, the server's only).
 */
interface Line { option_key: string | null; kind: string; name: string; quantity: number; price: number; fabric: string | null }
interface Option { key: string | null; total: number; tax: number }
interface QuoteView {
  shop: { name: string; logo_url: string | null; phone: string | null };
  quote: { number: number; status: string; valid_until: string | null; deposit_percent: number; customer_name: string; notes: string | null;
    chosen_option: string | null; responded_name: string | null; responded_at: string | null; tax_enabled: boolean; tax_type: string };
  lines: Line[];
  options: Option[];
}

const OPEN = new Set(['sent', 'change_requested']);

export default function PublicQuote({ token }: { token: string }) {
  const { t, i18n } = useTranslation();
  const { dir } = useDirection();
  const [view, setView] = useState<QuoteView | null>(null);
  const [failed, setFailed] = useState(false);
  const [option, setOption] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'approve' | 'request_change' | 'reject'>('approve');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = React.useCallback(async () => {
    try {
      const r = await fetch(apiUrl(`/api/public/quote/${token}`));
      if (!r.ok) throw new Error(String(r.status));
      const v = (await r.json()) as QuoteView;
      setView(v);
      setName((n) => n || v.quote.customer_name || '');
      if (v.options.length === 1) setOption(v.options[0].key);
    } catch { setFailed(true); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  // Round 4 N5: the riyal sign, as on every other money figure (not «ر.س» / «ریال»).
  const num = (n: number) => Number(n).toLocaleString(i18n.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (n: number) => <>{num(n)}{' '}<CurrencySymbol className="inline-block h-[0.9em] w-auto align-baseline" /></>;

  const send = async () => {
    if (!view || sending) return;
    setSending(true);
    setError('');
    try {
      const r = await fetch(apiUrl(`/api/public/quote/${token}/respond`), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: mode, option: mode === 'approve' ? option : null, name, note }),
      });
      const body = await r.json().catch(() => ({}));
      // The database's own sentence for a refusal (answered, expired), else ours.
      if (!r.ok) { setError(ownMessageOr({ code: body?.code, message: body?.error }, t('public_quote.failed'), { where: 'public_quote.respond', silent: true })); return; }
      await load();
    } catch { setError(t('public_quote.failed')); } finally { setSending(false); }
  };

  const page: React.CSSProperties = { minHeight: '100dvh', background: c.bg, color: c.text, fontFamily: customerFont.body, padding: '24px 16px' };
  const card: React.CSSProperties = { maxWidth: 640, margin: '0 auto', background: c.surface, borderRadius: customerRadius.card, padding: 20, boxShadow: c.shadow };
  const btn = (primary: boolean): React.CSSProperties => ({
    minHeight: 48, padding: '0 20px', borderRadius: customerRadius.sm, border: primary ? 'none' : `1px solid ${c.border}`,
    background: primary ? c.navy : c.surface, color: primary ? '#fff' : c.text, fontWeight: 700, fontSize: 16, cursor: 'pointer',
  });
  const input: React.CSSProperties = { width: '100%', minHeight: 48, padding: '0 12px', borderRadius: customerRadius.sm, border: `1px solid ${c.border}`,
    background: c.surface, color: c.text, fontSize: 16, boxSizing: 'border-box' };

  if (failed) {
    return <div dir={dir} style={page}><div style={card}><p style={{ fontSize: 16 }}>{t('public_quote.not_found')}</p></div></div>;
  }
  if (!view) {
    return <div dir={dir} style={page}><div style={card}><p style={{ fontSize: 16, color: c.textMuted }}>{t('public_quote.loading')}</p></div></div>;
  }

  const q = view.quote;
  const common = view.lines.filter((l) => l.option_key === null);
  const hasOptions = view.options.some((o) => o.key !== null);
  const open = OPEN.has(q.status);
  const lineRow = (l: Line, i: number) => (
    <li key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: `1px solid ${c.border}`, fontSize: 16 }}>
      <span>{l.name}{l.fabric ? ` — ${l.fabric}` : ''}{l.quantity !== 1 ? ` × ${l.quantity}` : ''}</span>
      <bdi style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{money(l.price * l.quantity)}</bdi>
    </li>
  );

  return (
    <div dir={dir} style={page}>
      <main style={card} data-testid="public-quote">
        <PublicLanguageSwitch className="mb-3" />
        <header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          {view.shop.logo_url && <img src={view.shop.logo_url} alt="" style={{ width: 48, height: 48, borderRadius: 12, objectFit: 'cover' }} />}
          <div>
            <h1 style={{ fontFamily: customerFont.display, fontSize: 22, margin: 0 }}>{view.shop.name}</h1>
            <p style={{ margin: 0, color: c.textMuted, fontSize: 15 }}>{t('public_quote.title', { n: q.number })}</p>
          </div>
        </header>
        <p style={{ fontSize: 16, margin: '0 0 4px' }}>{t('public_quote.for', { name: q.customer_name })}</p>
        {q.valid_until && <p style={{ fontSize: 15, color: c.textMuted, margin: '0 0 12px' }}>{t('public_quote.valid_until', { date: dateText(q.valid_until) })}</p>}
        {q.notes && <p style={{ fontSize: 16, margin: '0 0 12px' }}>{q.notes}</p>}

        {common.length > 0 && (
          <section style={{ marginBottom: 16 }}>
            {hasOptions && <h2 style={{ fontSize: 17, margin: '0 0 4px' }}>{t('public_quote.in_every_option')}</h2>}
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>{common.map(lineRow)}</ul>
          </section>
        )}

        {view.options.map((o) => {
          const own = view.lines.filter((l) => l.option_key === o.key && o.key !== null);
          const chosen = q.chosen_option === o.key && q.status !== 'sent';
          const selectable = open && hasOptions;
          return (
            <section key={o.key ?? 'all'} data-testid={`quote-option-${o.key ?? 'all'}`}
              style={{ border: `2px solid ${option === o.key && selectable ? c.navy : c.border}`, borderRadius: customerRadius.card, padding: 14, marginBottom: 12 }}>
              {hasOptions && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 17, fontWeight: 700, cursor: selectable ? 'pointer' : 'default' }}>
                  {selectable && <input type="radio" name="quote-option" checked={option === o.key} onChange={() => setOption(o.key)} style={{ width: 22, height: 22 }} />}
                  {t('public_quote.option', { key: o.key })}
                  {chosen && <span style={{ fontSize: 14, color: c.successText, background: c.successBg, borderRadius: 999, padding: '2px 10px' }}>{t('public_quote.chosen')}</span>}
                </label>
              )}
              {own.length > 0 && <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>{own.map(lineRow)}</ul>}
              <p style={{ display: 'flex', justifyContent: 'space-between', margin: '10px 0 0', fontSize: 18, fontWeight: 800 }}>
                <span>{t(q.tax_enabled ? 'public_quote.total_with_tax' : 'public_quote.total')}</span><bdi>{money(o.total)}</bdi>
              </p>
              {q.deposit_percent > 0 && (
                <p style={{ margin: '4px 0 0', fontSize: 15, color: c.textMuted }}>{t('public_quote.deposit', { percent: q.deposit_percent, amount: num((o.total * q.deposit_percent) / 100) })}{' '}<CurrencySymbol className="inline-block h-[0.9em] w-auto align-baseline" /></p>
              )}
            </section>
          );
        })}

        {q.status === 'change_requested' && (
          <p role="status" style={{ marginTop: 16, fontSize: 15, background: c.surfaceMuted, padding: 12, borderRadius: 10 }}>{t('public_quote.change_sent')}</p>
        )}
        {open ? (
          <section style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }} role="group" aria-label={t('public_quote.your_answer')}>
              {(['approve', 'request_change', 'reject'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                  style={{ ...btn(false), borderColor: mode === m ? c.navy : c.border, borderWidth: 2 }}>{t(`public_quote.mode.${m}`)}</button>
              ))}
            </div>
            <label htmlFor="pq-name" style={{ display: 'block', fontWeight: 700, fontSize: 16, marginBottom: 6 }}>{t('public_quote.your_name')}</label>
            <input id="pq-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} style={{ ...input, marginBottom: 12 }} />
            {mode !== 'approve' && (
              <>
                <label htmlFor="pq-note" style={{ display: 'block', fontWeight: 700, fontSize: 16, marginBottom: 6 }}>{t(mode === 'request_change' ? 'public_quote.change_note' : 'public_quote.reject_note')}</label>
                <textarea id="pq-note" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} rows={3} style={{ ...input, padding: 12, marginBottom: 12 }} />
              </>
            )}
            {error && <p role="alert" style={{ color: c.dangerText, background: c.dangerBg, padding: 10, borderRadius: 10, fontSize: 15 }}>{error}</p>}
            <button type="button" onClick={() => void send()}
              disabled={sending || name.trim().length < 2 || (mode === 'approve' && hasOptions && option === null) || (mode === 'request_change' && !note.trim())}
              style={{ ...btn(true), width: '100%', opacity: sending ? 0.6 : 1 }}>
              {t(`public_quote.send.${mode}`, { key: option ?? '' })}
            </button>
          </section>
        ) : (
          <p role="status" data-testid="quote-answered" style={{ marginTop: 16, fontSize: 16, fontWeight: 700, background: c.surfaceMuted, padding: 12, borderRadius: 10 }}>
            {t(`public_quote.status.${q.status}`, { name: q.responded_name || '', key: q.chosen_option || '' })}
          </p>
        )}
      </main>
    </div>
  );
}
