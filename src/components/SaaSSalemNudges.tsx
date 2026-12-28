import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { getAuthHeader } from './assistant/useAssistantStatus';

/**
 * Salem's own messages, for the platform (seen-salem-employee-task.md, phase 4): one switch for every shop, and
 * how many he sent and how many were opened from the preview in the last 30 days.
 */
interface NudgeStats { enabled: boolean; sent: number; clicked: number }

export default function SaaSSalemNudges() {
  const { t } = useTranslation();
  const [stats, setStats] = useState<NudgeStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      const res = await fetch('/api/super-admin/salem-nudges', { headers: await getAuthHeader() });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      if (live) setStats({ enabled: data.enabled !== false, sent: Number(data.sent) || 0, clicked: Number(data.clicked) || 0 });
    })().catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);

  const flip = async () => {
    if (!stats) return;
    const next = !stats.enabled;
    setBusy(true);
    try {
      const res = await fetch('/api/super-admin/salem-nudges', {
        method: 'PUT', headers: { ...(await getAuthHeader()), 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setStats({ ...stats, enabled: next });
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-salem-nudges-admin="" className="bg-surface p-8 rounded-[12px] border border-border space-y-4">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h3 id="salem-nudges-title" className="text-xl font-black text-content flex items-center gap-2">
            <MessageCircle className="text-brand" size={22} aria-hidden="true" />
            {t('saas.assistant_settings.nudges_title')}
          </h3>
          <p className="mt-1 text-sm font-medium text-content-muted">{t('saas.assistant_settings.nudges_desc')}</p>
        </div>
        {stats && (
          <button
            type="button"
            role="switch"
            aria-checked={stats.enabled}
            aria-labelledby="salem-nudges-title"
            disabled={busy}
            onClick={() => void flip()}
            className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60', stats.enabled ? 'bg-brand' : 'bg-content-muted/30')}
          >
            <span className={cn('inline-block size-4 rounded-full bg-white transition-transform', stats.enabled ? '-translate-x-6 rtl:translate-x-6' : '-translate-x-1 rtl:translate-x-1')} />
          </button>
        )}
      </div>
      {stats && (
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-surface-muted p-4">
            <dt className="text-sm font-bold text-content-muted">{t('saas.assistant_settings.nudges_sent')}</dt>
            <dd data-nudges-sent="" className="m-0 mt-1 text-2xl font-black text-content tabular-nums">{stats.sent.toLocaleString('en-US')}</dd>
          </div>
          <div className="rounded-xl bg-surface-muted p-4">
            <dt className="text-sm font-bold text-content-muted">{t('saas.assistant_settings.nudges_clicked')}</dt>
            <dd data-nudges-clicked="" className="m-0 mt-1 text-2xl font-black text-content tabular-nums">{stats.clicked.toLocaleString('en-US')}</dd>
          </div>
        </dl>
      )}
      {failed && <p role="alert" className="m-0 text-sm font-semibold text-danger">{t('saas.assistant_settings.nudges_error')}</p>}
    </div>
  );
}
