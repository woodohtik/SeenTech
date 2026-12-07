import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import VisualMeasurements from '../VisualMeasurements';
import { DialogFrame } from '../ui/DialogFrame';
import ThobeFigureArt from './ThobeFigureArt';
import { useStyleOptions } from '../../hooks/useStyleOptions';
import { STYLE_PARTS, styleEntries, type StyleGroupKey, type StyleGroupRow, type StyleOptionRow } from '../../constants/styleOptions';
import { partLabelKey } from './ThobeStyleZones';
import { PART_VIEWBOX, type StylePartKey } from './figureStyleZones';

/**
 * One part's options in a window (seen-thobe-tap-style-prefs-task.md, phase 1
 * item 4, the founder's decision of 7 December): «تفضيلات {الجزء}» and ×; the
 * part enlarged on the same thobe, drawn as chosen, beside its groups (the
 * same cards, drawings and names) -- above them under 700px; «مسح تفضيلات
 * {الجزء}» and «تم» at the bottom.
 *
 * Every choice is saved as it is made, so it stays open while options are
 * picked (question 3) and «تم», ×, Esc or a tap outside all just close it.
 * On a phone it comes up from the bottom of the screen, full width, at most
 * 90% of its height, its options scrolling inside.
 */

/** The two groups the thobe does not draw (question 8): named under the close-up of their part. */
const NAMED: readonly StyleGroupKey[] = ['collarPadding', 'cuttingType'];

export default function StylePartDialog({ id, part, values, onChange, onClose, styleRows, styleGroups, saved, readOnly }: {
  id?: string;
  part: StylePartKey;
  values: object;
  onChange: (field: string, value: string) => void;
  onClose: () => void;
  styleRows?: readonly StyleOptionRow[];
  styleGroups?: readonly StyleGroupRow[];
  saved?: object | null;
  readOnly?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const { groups: offered } = useStyleOptions(styleRows, styleGroups);
  const groups = (STYLE_PARTS.find((p) => p.key === part)?.groups ?? []) as readonly StyleGroupKey[];
  const name = t(partLabelKey(part));
  const named = styleEntries(values, offered, t, groups.filter((g) => NAMED.includes(g)));
  const [, , vw, vh] = PART_VIEWBOX[part].split(' ').map(Number);

  return (
    <DialogFrame
      id={id}
      onClose={onClose}
      closeOnOutside
      labelledBy={titleId}
      dir={i18n.dir()}
      overlayClassName="flex items-end justify-center min-[700px]:items-center min-[700px]:p-4"
      panelClassName="flex w-full max-w-[780px] max-h-[90dvh] flex-col rounded-t-2xl bg-surface shadow-xl min-[700px]:rounded-2xl"
    >
      <div data-style-dialog={part} className="contents">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 id={titleId} className="m-0 text-lg font-extrabold text-content">
            {t('measurements.style_tap.part_title', { part: name })}
          </h2>
          <button type="button" onClick={onClose} aria-label={t('measurements.style_tap.close')}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-border text-content-muted hover:border-brand hover:text-content">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto overscroll-contain p-4 min-[700px]:grid-cols-[240px_minmax(0,1fr)] min-[700px]:items-start">
          <div data-style-preview="" className="min-[700px]:sticky min-[700px]:top-0">
            <div className="rounded-2xl border border-border bg-surface-muted p-2">
              <ThobeFigureArt viewBox={PART_VIEWBOX[part]} styleValues={values}
                className="mx-auto block h-36 w-auto max-w-full min-[700px]:h-auto min-[700px]:w-full"
                style={{ aspectRatio: `${vw} / ${vh}` }} />
            </div>
            {named.length > 0 && (
              <p className="m-0 mt-2 text-center text-sm font-bold text-content-muted" aria-live="polite">
                {named.map((e) => <React.Fragment key={e.group}>{e.groupLabel}: <b className="text-content">{e.label}</b></React.Fragment>)}
              </p>
            )}
          </div>
          <div className="min-w-0">
            <VisualMeasurements only={groups} clearable values={values} onChange={onChange} readOnly={readOnly}
              styleRows={styleRows} styleGroups={styleGroups} saved={saved} />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
          {readOnly ? <span /> : (
            <button type="button" onClick={() => groups.forEach((g) => onChange(g, ''))}
              className="min-h-11 rounded-xl px-3 text-sm font-bold text-content-muted hover:bg-surface-muted hover:text-content">
              {t('measurements.style_tap.clear_part', { part: name })}
            </button>
          )}
          <button type="button" onClick={onClose} className="min-h-11 rounded-xl bg-brand px-6 font-bold text-white">
            {t('measurements.style_tap.done')}
          </button>
        </div>
      </div>
    </DialogFrame>
  );
}
