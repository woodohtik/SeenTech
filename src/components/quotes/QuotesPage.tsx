import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { cn } from '../../lib/utils';
import { supabase } from '../../lib/supabase/client';
import { QuoteEditor, type QuoteRow } from './QuoteEditor';
import { dateText } from '../../lib/dateText';
import { localDateISO } from '../../utils/localDate';

const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-surface-muted text-content-muted', sent: 'bg-brand/10 text-brand', change_requested: 'bg-warning/10 text-warning',
  approved: 'bg-success/10 text-success', rejected: 'bg-danger/10 text-danger', expired: 'bg-surface-muted text-content-muted',
  converted: 'bg-success/10 text-success',
};

/**
 * «عروض الأسعار» (seen-open-verticals-task.md, shared item 3): the shop's
 * quotes, newest first, each with its status; a new one, or open one.
 */
export default function QuotesPage({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<QuoteRow | 'new' | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('quotes').select('*').eq('tenant_id', tenantId).order('created_at', { ascending: false }).limit(200);
    setQuotes((data || []) as QuoteRow[]);
    setLoading(false);
  }, [tenantId]);
  useEffect(() => { void load(); }, [load]);

  const expired = (q: QuoteRow) => (q.status === 'sent' || q.status === 'change_requested') && !!q.valid_until && q.valid_until < localDateISO();

  return (
    <div className="space-y-5" data-testid="quotes-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-black text-content">{t('quotes.page_title')}</h2>
        <button type="button" onClick={() => setOpen('new')}
          className="min-h-11 inline-flex items-center gap-2 px-4 rounded-xl bg-brand text-white font-bold"><Plus size={16} aria-hidden="true" />{t('quotes.new')}</button>
      </div>
      {!loading && quotes.length === 0 && <p className="text-sm text-content-muted p-6 rounded-2xl border border-dashed border-border">{t('quotes.empty')}</p>}
      <ul className="space-y-2">
        {quotes.map((q) => {
          const s = expired(q) ? 'expired' : q.status;
          return (
            <li key={q.id}>
              <button type="button" onClick={() => setOpen(q)}
                className="w-full flex flex-wrap items-center gap-x-4 gap-y-1 min-h-14 px-4 py-3 rounded-2xl border border-border bg-surface text-start hover:border-brand">
                <span className="font-black text-content tabular-nums">#{q.quote_number}</span>
                <span className="font-bold text-content">{q.customer_name}</span>
                <span className={cn('text-sm font-bold px-2 py-0.5 rounded-full', STATUS_STYLE[s] || STATUS_STYLE.draft)}>{t(`quotes.status.${s}`)}</span>
                <span className="ms-auto text-sm text-content-muted">{dateText(q.created_at)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <QuoteEditor tenantId={tenantId} quote={open === 'new' ? null : open} onClose={() => setOpen(null)} onSaved={() => void load()} />
      )}
    </div>
  );
}
