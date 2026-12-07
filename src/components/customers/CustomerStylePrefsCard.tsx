/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 2: «تفضيلات التفصيل
 * (اختياري)» on the customer page -- the order's options (the same cards,
 * drawings and names) under the five parts of the thobe. They fill the
 * customer's orders; each order can change them.
 *
 *  - It starts folded (question 6), showing what is chosen as the order's
 *    details do (StyleChoices), or that nothing is. Folded, it is the
 *    summary: pressing a chosen one opens the window of its part of the
 *    thobe (seen-thobe-tap-style-prefs-task.md, 7 December).
 *  - Its header opens it: the hint, «مسح التفضيلات», a button for each part
 *    of the thobe (its window) and the whole list. Pressing a chosen option
 *    takes it back.
 *  - From a content width of 1024, a button in its header folds the whole
 *    side panel (these and the notes) to a strip at the screen's side.
 */
import React, { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Scissors, StickyNote } from 'lucide-react';
import VisualMeasurements from '../VisualMeasurements';
import StyleFigurePicker from '../measurements/StyleFigurePicker';
import { partLabelKey } from '../measurements/ThobeStyleZones';
import { partOfGroup, type StylePartKey } from '../measurements/figureStyleZones';
import StyleChoices from '../measurements/StyleChoices';
import { countStylePrefs } from '../../utils/customerStylePrefs';
import { cn } from '../../lib/utils';
import type { StyleGroupRow, StyleOptionRow } from '../../constants/styleOptions';

const CARD = 'bg-surface rounded-2xl border border-border shadow-sm p-4 main-640:p-6';

interface Props {
  values: Record<string, unknown>;
  /** The customer's stored preferences (a hidden group with one still shows). */
  saved: Record<string, unknown> | null;
  onChange: (field: string, value: string) => void;
  onClear: () => void;
  onFoldSide: () => void;
  sidePanelId: string;
  /** Given rows instead of the shop's (tests). */
  styleRows?: readonly StyleOptionRow[];
  styleGroups?: readonly StyleGroupRow[];
  /**
   * seen-thobe-tap-style-prefs-task.md, phase 3: the parts of the thobe the
   * shop offers, and what opens a part's window (the page owns it).
   */
  parts?: readonly StylePartKey[];
  onPart?: (part: StylePartKey) => void;
  /** The shop shows the data view only (no drawing): a small thobe to press at the card's top. */
  withFigure?: boolean;
}

export function CustomerStylePrefsCard({ values, saved, onChange, onClear, onFoldSide, sidePanelId, styleRows, styleGroups, parts, onPart, withFigure }: Props) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const count = countStylePrefs(values);
  // The panel is at the screen's left in Arabic and Urdu, its right in English.
  const FoldIcon = i18n.language === 'en' ? PanelRightClose : PanelLeftClose;
  const offered = parts ?? [];
  // A chosen one in the summary opens the window of its part (none for a part the shop does not offer).
  const pickGroup = onPart ? (group: string) => { const p = partOfGroup(group); if (p && offered.includes(p)) onPart(p); } : undefined;

  return (
    <section aria-label={t('customers.style_prefs.title')} className={cn(CARD, '@container')}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onFoldSide}
          aria-expanded="true"
          aria-controls={sidePanelId}
          aria-label={t('customers.style_prefs.fold_side')}
          title={t('customers.style_prefs.fold_side')}
          className="hidden main-1024:inline-flex w-11 h-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-content-muted hover:text-brand hover:border-brand/40 transition-all"
        >
          <FoldIcon size={20} aria-hidden="true" />
        </button>
        <h3 className="m-0 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls={bodyId}
            className="w-full min-h-12 flex items-center justify-between gap-3 text-start rounded-xl px-2 hover:bg-surface-muted transition-all"
          >
            <span className="flex items-center gap-2 text-lg font-bold text-content whitespace-nowrap">
              <Scissors size={20} className="text-brand" aria-hidden="true" />
              {t('customers.style_prefs.title')}
              <span className="hidden @min-[28rem]:inline text-sm font-bold text-content-muted">({t('common.optional')})</span>
            </span>
            <span className="flex items-center gap-2 text-sm font-bold text-brand shrink-0">
              {count > 0 && <span>{t('customers.style_prefs.count', { count })}</span>}
              <ChevronDown size={20} aria-hidden="true" className={cn('transition-transform motion-reduce:transition-none', open && 'rotate-180')} />
            </span>
          </button>
        </h3>
      </div>

      {!open && (count > 0
        ? <StyleChoices values={values} styleRows={styleRows} className="mt-3" onPick={withFigure ? undefined : pickGroup} />
        : <p className="mt-3 text-sm text-content-muted">{t('customers.style_prefs.none')}</p>)}

      <div id={bodyId} hidden={!open}>
        {open && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3 mt-3 mb-6">
              <p className="text-sm text-content-muted">{t('customers.style_prefs.hint')}</p>
              <button type="button" onClick={onClear} className="min-h-11 text-sm font-bold text-content-muted hover:text-content px-3 py-2 rounded-xl hover:bg-surface-muted">
                {t('customers.style_prefs.clear')}
              </button>
            </div>
            {withFigure ? (
              <StyleFigurePicker width={220} values={values} saved={saved} onChange={onChange} styleRows={styleRows} styleGroups={styleGroups} />
            ) : (
              <>
                {onPart && offered.length > 0 && (
                  <div role="group" aria-label={t('measurements.style_tap.parts_label')} className="flex flex-wrap gap-2 mb-5">
                    {offered.map((p) => (
                      <button key={p} type="button" data-style-part-button={p} aria-haspopup="dialog" onClick={() => onPart(p)}
                        className="min-h-11 px-3.5 rounded-full border-[1.5px] border-border bg-surface text-sm font-bold text-content transition-colors hover:border-brand/40">
                        {t(partLabelKey(p))}
                      </button>
                    ))}
                  </div>
                )}
                <VisualMeasurements layout="parts" clearable values={values} saved={saved} onChange={onChange} styleRows={styleRows} styleGroups={styleGroups} />
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** The side panel folded: a strip at the screen's side that opens it back. */
export function CustomerSideStrip({ count, hasNotes, onOpen, sidePanelId }: { count: number; hasNotes: boolean; onOpen: () => void; sidePanelId: string }) {
  const { t, i18n } = useTranslation();
  const OpenIcon = i18n.language === 'en' ? PanelRightOpen : PanelLeftOpen;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-expanded="false"
      aria-controls={sidePanelId}
      aria-label={t('customers.style_prefs.open_side')}
      title={t('customers.style_prefs.open_side')}
      className="sticky top-4 w-14 flex flex-col items-center gap-3 py-4 rounded-2xl border border-border bg-surface shadow-sm text-content-muted hover:text-brand hover:border-brand/40 transition-all"
    >
      <OpenIcon size={20} aria-hidden="true" />
      <Scissors size={20} className="text-brand" aria-hidden="true" />
      <span aria-hidden="true" className="[writing-mode:vertical-rl] text-sm font-bold text-content whitespace-nowrap">{t('customers.style_prefs.title')}</span>
      {count > 0 && <span className="min-w-7 h-7 px-1.5 rounded-full bg-brand text-white text-sm font-bold flex items-center justify-center">{count}</span>}
      {hasNotes && <span title={t('customers.style_prefs.notes_written')}><StickyNote size={18} aria-hidden="true" /></span>}
    </button>
  );
}
