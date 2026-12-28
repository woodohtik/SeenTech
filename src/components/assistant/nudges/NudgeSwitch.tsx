import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { getAuthHeader } from '../useAssistantStatus';

/**
 * «يراسلني من نفسه» on Salem's page (seen-salem-employee-task.md, phase 4): per employee, on unless turned off.
 * Off, the server sends this employee nothing of his own (salemNudgeRun.ts reads it on every check).
 */
export async function readNudgeSwitch(): Promise<boolean | null> {
  const headers = await getAuthHeader();
  if (!headers.Authorization) return null;
  const res = await fetch('/api/assistant/nudges/prefs', { headers });
  if (!res.ok) return null;
  return (await res.json())?.enabled !== false;
}

export async function saveNudgeSwitch(enabled: boolean): Promise<boolean> {
  const headers = { ...(await getAuthHeader()), 'Content-Type': 'application/json' };
  const res = await fetch('/api/assistant/nudges/prefs', { method: 'PUT', headers, body: JSON.stringify({ enabled }) });
  return res.ok;
}

export function NudgeSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    readNudgeSwitch().then((v) => { if (live) setOn(v); }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  if (on === null) return null;
  const flip = async () => {
    const next = !on;
    setBusy(true);
    setOn(next);
    const ok = await saveNudgeSwitch(next).catch(() => false);
    if (!ok) setOn(!next);
    setBusy(false);
  };

  return (
    <div data-profile-card="" className={cn('flex items-center gap-4 px-4 py-3', className)}>
      <div className="min-w-0 flex-1">
        <p id="salem-self-title" className="m-0 text-[16px] leading-[24px]">{t('ai.nudges.self_title')}</p>
        <p className="m-0 mt-0.5 text-[14px] leading-[20px] text-[var(--sc-muted)]">{t('ai.nudges.self_note')}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="salem-self-title"
        disabled={busy}
        onClick={() => void flip()}
        className={cn('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60', on ? 'bg-[var(--sc-mic)]' : 'bg-content-muted/30')}
      >
        <span className={cn('inline-block size-4 rounded-full bg-white transition-transform', on ? '-translate-x-6 rtl:translate-x-6' : '-translate-x-1 rtl:translate-x-1')} />
      </button>
    </div>
  );
}
