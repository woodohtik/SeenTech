import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getAuthHeader } from '../../assistant/useAssistantStatus';
import { localeOf } from '../../../lib/direction';
import { Card } from './ui';

/* seen-assistant-admin-task.md, phase 3 item 8: the last changes to the settings, each field's before and after.
   A key's line says only that it changed; so does the instructions' text. */
export interface ChangeLine { changed_at: string; changed_by: string | null; field: string; old_value: string | null; new_value: string | null }
type T = (key: string, o?: Record<string, unknown>) => string;

const BOOLEAN = new Set(['is_enabled', 'tool_add_item', 'tool_excel_import', 'voice_enabled']);

/** One change in words: «الحد اليومي: من 100 إلى 200», «تغيّر مفتاح gemini». */
export function describeChange(c: Pick<ChangeLine, 'field' | 'old_value' | 'new_value'>, t: T): string {
  const k = (key: string, o?: Record<string, unknown>) => t(`saas.assistant_centre.changes.${key}`, o);
  if (c.field.startsWith('api_key:')) return k('key_changed', { provider: c.field.slice(8) });
  if (c.field === 'system_prompt') return k('prompt_changed');
  const value = (v: string | null) => {
    if (v === null) return k('empty');
    if (BOOLEAN.has(c.field)) return v === 'true' ? k('on') : k('off');
    if (c.field === 'budget_action') return v === 'stop' ? t('saas.assistant_centre.controls.budget_stop') : t('saas.assistant_centre.controls.budget_alert');
    return v;
  };
  return k('from_to', { field: k(`fields.${c.field}`), from: value(c.old_value), to: value(c.new_value) });
}

export default function ChangesCard({ version }: { version: number }) {
  const { t, i18n } = useTranslation();
  const q = useQuery({
    queryKey: ['assistant-settings-changes', version],
    queryFn: async (): Promise<ChangeLine[]> => {
      const res = await fetch('/api/super-admin/assistant-settings/changes', { headers: await getAuthHeader() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).items ?? [];
    },
  });
  const when = (iso: string) => new Date(iso).toLocaleString(localeOf(i18n.language), { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Riyadh' });
  return (
    <Card title={t('saas.assistant_centre.changes.title')}>
      {q.isError ? <p className="text-sm text-danger font-bold">{t('saas.assistant_centre.load_failed')}</p>
        : !q.data?.length ? <p className="text-sm text-content-muted font-medium">{t('saas.assistant_centre.changes.none')}</p>
        : (
          <ul className="divide-y divide-border/60">
            {q.data.map((c, i) => (
              <li key={`${c.changed_at}-${c.field}-${i}`} className="py-2.5 grid gap-0.5 main-640:grid-cols-[12rem_1fr] main-640:gap-3">
                <span className="text-sm text-content-muted font-medium">{when(c.changed_at)}</span>
                <span className="text-sm text-content font-medium min-w-0 break-words">
                  <bdi>{describeChange(c, t)}</bdi>
                  {c.changed_by && <span className="text-content-muted"> (<bdi>{c.changed_by}</bdi>)</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
    </Card>
  );
}
