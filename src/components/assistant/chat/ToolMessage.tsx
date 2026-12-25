/**
 * Salem's data inside his bubble (seen-salem-chat-round2-task.md, item 10): plain lines at the message's
 * own size -- the name bold, the details under it, an empty line between items. No frame, title, icon or
 * coloured chip. A long list shows its first 5, «و8 غيرها», and «اعرض الباقي» opens the rest in place.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isRtlLang, localeOf } from '../../../lib/direction';
import { getUnitLabel } from '../../../utils/fabricUomConverter';
import { CurrencySymbol } from '../../CurrencySymbol';
import { Highlighted } from './Highlighted';
import { SHOWN_ITEMS, formatAmount, startsWithComma, toolSections, type Line, type Seg, type ToolSection } from './toolText';

function Amount({ value }: { value: number }) {
  const rtl = isRtlLang(useTranslation().i18n.language);
  const sign = <CurrencySymbol className="h-[0.7em] w-auto shrink-0 self-center text-[var(--sc-muted)]" />;
  return (
    <span data-amount="" className="inline-flex items-baseline gap-1 whitespace-nowrap tabular-nums" dir={rtl ? 'rtl' : 'ltr'}>
      {!rtl && sign}<span>{formatAmount(value)}</span>{rtl && sign}
    </span>
  );
}

const Segs = ({ segs, q }: { segs: Seg[]; q?: string }) => <>{segs.map((s, i) => (typeof s === 'string' ? <Highlighted key={i} text={s} query={q} /> : <Amount key={i} value={s.money} />))}</>;

function LineView({ line, q }: { line: Line; q?: string }) {
  return (
    <span className="block">
      {line.strong && <strong className="font-semibold"><Segs segs={line.strong} q={q} /></strong>}
      {line.strong && line.text && !startsWithComma(line.text) && ' '}
      {line.text && <Segs segs={line.text} q={q} />}
    </span>
  );
}

function SectionView({ section, q }: { section: ToolSection; q?: string }) {
  const { t } = useTranslation();
  const [shownAll, setAll] = useState(false);
  // A search that finds something in the hidden items opens them.
  const all = shownAll || Boolean(q);
  const hidden = section.blocks.length - SHOWN_ITEMS;
  const shown = all || hidden <= 0 ? section.blocks : section.blocks.slice(0, SHOWN_ITEMS);
  return (
    <div className="flex flex-col gap-[1.2em]">
      {section.title && <strong className="block font-semibold"><Highlighted text={section.title} query={q} /></strong>}
      {section.empty ? <p className="m-0"><Highlighted text={section.empty} query={q} /></p> : shown.map((block, i) => (
        <p key={i} className="m-0">{block.map((line, j) => <LineView key={j} line={line} q={q} />)}</p>
      ))}
      {!all && hidden > 0 && (
        <p className="m-0">
          <span>{t('ai.more_count', { count: hidden })}</span>{' '}
          <button type="button" onClick={() => setAll(true)} className="text-[var(--sc-link)] font-semibold underline-offset-2 hover:underline">
            {t('ai.show_all')}
          </button>
        </p>
      )}
    </div>
  );
}

export function ToolMessage({ name, result, highlight }: { name: string; result: any; highlight?: string }) {
  const { t, i18n } = useTranslation();
  const sections = toolSections(name, result, { t, locale: localeOf(i18n.language), unitLabel: (u) => getUnitLabel(u, i18n.language) });
  if (sections.length === 0) return null;
  return (
    <div data-tool-message={name} className="flex flex-col gap-[1.2em] text-[15px] leading-[20px] text-[var(--sc-ink)]">
      {sections.map((s, i) => <SectionView key={i} section={s} q={highlight} />)}
    </div>
  );
}
