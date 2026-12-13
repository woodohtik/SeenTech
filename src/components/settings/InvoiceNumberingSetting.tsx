import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Hash } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useConfirm } from '../../contexts/ConfirmContext';
import { cn } from '../../lib/utils';
import { startProblem, type InvoiceNumbering, type StartProblem } from './invoiceNumbering';
import { OFFLINE_BLOCK_SIZE } from '../../lib/offline/offlineNumbers';

/**
 * «ترقيم الفواتير», at the top of «تخطيط الفاتورة»
 * (seen-quickstart-settings-invoice-numbers-task.md, phase 3): the last invoice
 * issued, the next one and the lowest start allowed; whoever has settings.tax
 * (Q5) sets the next number (set_invoice_number_start). The prefix «INV-» stays (Q4).
 */
const inv = (n: number) => `INV-${n}`;

export default function InvoiceNumberingSetting() {
  const { t } = useTranslation();
  const { confirm } = useConfirm();
  const [info, setInfo] = useState<InvoiceNumbering | null>(null);
  const [value, setValue] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [serverError, setServerError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_invoice_numbering');
    if (!error && data) setInfo(data as InvoiceNumbering);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!info) return null;

  const problem = value ? startProblem(value, info) : null;
  const problemText = (p: StartProblem) => {
    if (p.kind === 'below') return t('settings_page.invoice_numbering.error_below', { last: p.last });
    if (p.kind === 'reserved') return t('settings_page.invoice_numbering.error_reserved', { to: p.to });
    return t(`settings_page.invoice_numbering.error_${p.kind}`);
  };
  const error = serverError ?? (problem ? problemText(problem) : null);
  const start = Number(value);

  const save = async () => {
    if (!value || problem) return;
    if (!(await confirm({ description: t('settings_page.invoice_numbering.confirm', { start }), confirmLabel: t('settings_page.invoice_numbering.save') }))) return;
    setState('saving');
    const { error: rpcError } = await supabase.rpc('set_invoice_number_start', { p_start: start });
    if (rpcError) { setServerError(rpcError.message); setState('idle'); return; }
    setValue('');
    setState('saved');
    await load();
  };

  const stats: [string, string][] = [
    [t('settings_page.invoice_numbering.last_issued'), info.last_issued != null ? inv(info.last_issued) : t('settings_page.invoice_numbering.none')],
    [t('settings_page.invoice_numbering.next'), inv(info.next)],
    [t('settings_page.invoice_numbering.min_allowed'), String(info.min_allowed)],
  ];

  return (
    <section aria-labelledby="invoice-numbering-title" data-invoice-numbering="" className="bg-surface rounded-2xl border border-border shadow-sm p-5 main-640:p-6 mb-6">
      <div className="flex items-start gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0"><Hash size={20} /></div>
        <div className="min-w-0">
          <h3 id="invoice-numbering-title" className="text-lg font-black text-content">{t('settings_page.invoice_numbering.title')}</h3>
          <p className="text-sm text-content-muted">{t('settings_page.invoice_numbering.subtitle')}</p>
        </div>
      </div>

      <dl className="grid grid-cols-1 main-640:grid-cols-3 gap-3">
        {stats.map(([label, shown]) => (
          <div key={label} className="rounded-xl border border-border px-3 py-2.5">
            <dt className="text-sm font-bold text-content-muted">{label}</dt>
            <dd className="text-lg font-black text-content" dir="ltr" style={{ textAlign: 'start' }}>{shown}</dd>
          </div>
        ))}
      </dl>
      {/* Founder's ruling (12 Dec): a cashier device reserves numbers for offline sales when the POS
          opens, from the same counter, so the first online invoice can come after them. */}
      <p className="text-sm text-content-muted">{t('settings_page.invoice_numbering.offline_note', { size: OFFLINE_BLOCK_SIZE })}</p>

      {info.can_change && (
        <div className="mt-4">
          <label htmlFor="invoice-number-start" className="block text-sm font-bold text-content-muted mb-1">{t('settings_page.invoice_numbering.start_label')}</label>
          <div className="flex flex-wrap items-center gap-3">
            <input id="invoice-number-start" inputMode="numeric" autoComplete="off" dir="ltr" value={value}
              onChange={(e) => { setValue(e.target.value.trim().slice(0, 10)); setServerError(null); setState('idle'); }}
              aria-invalid={error ? true : undefined} aria-describedby="invoice-number-start-note"
              placeholder={String(Math.max(info.min_allowed, info.next))}
              className={cn('h-12 w-48 rounded-xl border-2 bg-surface px-3 text-base font-bold text-content outline-none focus:border-brand', error ? 'border-danger' : 'border-border')} />
            <button type="button" onClick={() => void save()} disabled={!value || !!problem || state === 'saving'}
              className="h-12 rounded-xl bg-brand px-6 text-sm font-black text-white disabled:opacity-50">
              {t('settings_page.invoice_numbering.save')}
            </button>
            {state === 'saved' && <span className="inline-flex items-center gap-1 text-sm font-bold text-success"><CheckCircle2 size={16} />{t('settings_page.invoice_numbering.saved')}</span>}
          </div>
          <div id="invoice-number-start-note" className="mt-2 space-y-1">
            {error && <p role="alert" className="text-sm font-bold text-danger">{error}</p>}
            {value && !error && (
              <p className="rounded-lg border border-dashed border-border bg-surface-muted px-3 py-2 text-sm text-content">
                {t('settings_page.invoice_numbering.preview', { first: inv(start), second: inv(start + 1) })}{' '}
                <span className="font-bold text-success">✓ {t('settings_page.invoice_numbering.ok')}</span>
              </p>
            )}
            <p className="text-sm text-content-muted">{t('settings_page.invoice_numbering.hint')}</p>
          </div>
        </div>
      )}
    </section>
  );
}
