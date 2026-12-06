import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import VisualMeasurements from '../VisualMeasurements';
import { STYLE_PARTS, type StyleGroupKey, type StyleGroupRow, type StyleOptionRow } from '../../constants/styleOptions';
import { partLabelKey } from './ThobeStyleZones';
import type { StylePartKey } from './figureStyleZones';

/**
 * One part's options (seen-thobe-tap-style-prefs-task.md, phase 1 item 4):
 * its title, its groups (the same cards, drawings and names), «مسح تفضيلات
 * {الجزء}» and «تم». Stays open while options are picked (question 3); Esc or
 * «تم» closes it and the caller puts the focus back on the part's mark.
 * In the page's flow beside or under the thobe -- never fixed over it.
 */
export default function StylePartPanel({ id, part, values, onChange, onClose, styleRows, styleGroups, saved, readOnly }: {
  id: string;
  part: StylePartKey;
  values: object;
  onChange: (field: string, value: string) => void;
  onClose: () => void;
  styleRows?: readonly StyleOptionRow[];
  styleGroups?: readonly StyleGroupRow[];
  saved?: object | null;
  readOnly?: boolean;
}) {
  const { t } = useTranslation();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const groups = (STYLE_PARTS.find((p) => p.key === part)?.groups ?? []) as readonly StyleGroupKey[];
  const name = t(partLabelKey(part));

  // Opening it (or moving to another part) takes the focus to its title.
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, [part]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <section id={id} role="group" aria-labelledby={`${id}-title`} data-style-panel={part}
      className="rounded-2xl border-2 border-brand bg-surface p-4 min-w-0">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h3 ref={titleRef} id={`${id}-title`} tabIndex={-1} className="m-0 text-lg font-extrabold text-content focus:outline-none">
          {t('measurements.style_tap.part_title', { part: name })}
        </h3>
        <button type="button" onClick={onClose} aria-label={t('measurements.style_tap.close')}
          className="w-11 h-11 shrink-0 grid place-items-center rounded-xl border border-border text-content-muted hover:text-content hover:border-brand">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <VisualMeasurements only={groups} clearable values={values} onChange={onChange} readOnly={readOnly}
        styleRows={styleRows} styleGroups={styleGroups} saved={saved} />
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
          <button type="button" onClick={() => groups.forEach((g) => onChange(g, ''))}
            className="min-h-11 px-3 rounded-xl text-sm font-bold text-content-muted hover:bg-surface-muted hover:text-content">
            {t('measurements.style_tap.clear_part', { part: name })}
          </button>
          <button type="button" onClick={onClose} className="min-h-11 px-5 rounded-xl bg-brand text-white font-bold">
            {t('measurements.style_tap.done')}
          </button>
        </div>
      )}
    </section>
  );
}
