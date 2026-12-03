import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronUp, ChevronDown, Eye, EyeOff, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import type { StyleGroupKey, StyleOption } from '../../constants/styleOptions';
import { StyleDrawing } from '../measurements/styleDrawings';
import { addCustomOption, groupRows, moveOption, toggleHidden, STYLE_CUSTOM_LIMIT, type StyleOptionNames } from './styleOptionsEditor';
import CustomStyleOptionDialog from './CustomStyleOptionDialog';
import { StyleGroupVisibility } from './StyleGroupVisibility';

/**
 * «خيارات التفصيل» (seen-measurement-templates-task.md, phase 5): per group,
 * the shop orders its options, hides the ones it does not offer, and adds
 * its own with a name and a picture. Hiding is the only removal: an order or
 * customer that chose it still reads its name. The three database enum
 * groups (padding, closure, its visibility) take none of the shop's own.
 */
const ICON_BUTTON = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-[8px] border border-border text-content disabled:opacity-40';

export default function StyleOptionsSetting({ tenantId, canEdit }: { tenantId: string; canEdit: boolean }) {
  const { t } = useTranslation();
  const { groups, reload } = useStyleOptions();
  const [groupKey, setGroupKey] = useState<StyleGroupKey>('collarType');
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const group = groups.find((g) => g.key === groupKey) ?? groups[0];
  const own = group.all.filter((o) => o.kind === 'custom').length;

  const save = async (list: StyleOption[]): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.from('tenant_style_options').upsert(groupRows(tenantId, group, list), { onConflict: 'tenant_id,group_key,option_key' });
    setBusy(false);
    if (e) { setError(t('settings_page.style_options.save_failed')); return false; }
    await reload();
    return true;
  };

  const add = async (names: StyleOptionNames, imageUrl: string | null) => {
    try {
      if (await save(addCustomOption(group, names, imageUrl))) setAdding(false);
    } catch (e) {
      setError(t(`settings_page.style_options.error_${(e as Error).message}`, { count: STYLE_CUSTOM_LIMIT }));
    }
  };

  const nameOf = (o: StyleOption) => o.label ?? t(o.labelKey!);
  const disabled = !canEdit || busy;

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-4 main-720:p-6" aria-labelledby="style-options-title">
      <div className="space-y-1">
        <h2 id="style-options-title" className="text-lg font-bold text-content">{t('settings_page.style_options.title')}</h2>
        <p className="text-sm text-content-muted">{t('settings_page.style_options.description')}</p>
      </div>
      <label className="block max-w-sm space-y-1 text-sm font-medium text-content">
        <span>{t('settings_page.style_options.group')}</span>
        <select
          className="h-12 w-full rounded-[8px] border border-border bg-surface px-3 text-base text-content outline-none focus:border-brand"
          value={group.key}
          onChange={(e) => { setGroupKey(e.target.value as StyleGroupKey); setError(null); }}
        >
          {groups.map((g) => <option key={g.key} value={g.key}>{t(g.labelKey)}{g.hidden ? ` ${t('settings_page.style_options.group_hidden_suffix')}` : ''}</option>)}
        </select>
      </label>
      <StyleGroupVisibility tenantId={tenantId} group={group} canEdit={canEdit} onSaved={reload} />
      {/* A hidden group's options stay editable, faded. */}
      <ul className={`divide-y divide-border rounded-xl border border-border${group.hidden ? ' opacity-60' : ''}`}>
        {group.all.map((o, i) => {
          const name = nameOf(o);
          return (
            <li key={o.id} className="flex items-center gap-3 p-3">
              <StyleDrawing group={group.key} option={o} size={48} className={o.hidden ? 'opacity-40 text-content-muted' : 'text-brand'} />
              <div className="min-w-0 flex-1">
                <p className={`text-base font-semibold break-words ${o.hidden ? 'text-content-muted line-through' : 'text-content'}`}>{name}</p>
                {(o.hidden || o.kind === 'custom') && (
                  <p className="text-sm text-content-muted">
                    {[o.kind === 'custom' ? t('settings_page.style_options.own') : '', o.hidden ? t('settings_page.style_options.hidden') : ''].filter(Boolean).join('، ')}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" className={ICON_BUTTON} disabled={disabled || i === 0} aria-label={t('settings_page.style_options.up', { name })}
                  onClick={() => save(moveOption(group.all, o.id, -1))}><ChevronUp size={18} aria-hidden="true" /></button>
                <button type="button" className={ICON_BUTTON} disabled={disabled || i === group.all.length - 1} aria-label={t('settings_page.style_options.down', { name })}
                  onClick={() => save(moveOption(group.all, o.id, 1))}><ChevronDown size={18} aria-hidden="true" /></button>
                <button type="button" className={ICON_BUTTON} disabled={disabled} aria-pressed={o.hidden}
                  aria-label={t(o.hidden ? 'settings_page.style_options.show' : 'settings_page.style_options.hide', { name })}
                  onClick={() => save(toggleHidden(group.all, o.id))}>
                  {o.hidden ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {error && !adding && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      {group.enumType ? (
        <p className="text-sm text-content-muted">{t('settings_page.style_options.enum_note')}</p>
      ) : canEdit && (
        <button type="button" disabled={busy || own >= STYLE_CUSTOM_LIMIT} onClick={() => { setError(null); setAdding(true); }}
          className="inline-flex h-12 items-center gap-2 rounded-[8px] bg-brand px-4 text-base font-semibold text-white disabled:opacity-50">
          <Plus size={18} aria-hidden="true" />{t('settings_page.style_options.add')}
        </button>
      )}
      {adding && (
        <CustomStyleOptionDialog tenantId={tenantId} groupName={t(group.labelKey)} busy={busy} error={error}
          onClose={() => { setAdding(false); setError(null); }} onAdd={add} onError={setError} />
      )}
    </section>
  );
}
