import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Lightbulb, Mic } from 'lucide-react';
import { cn } from '../lib/utils';
import { Measurements } from '../types';
import Branding from './Branding';
import VoiceMeasurementWizard from './VoiceMeasurementWizard';
import { isSpeechRecognitionSupported } from '../hooks/useSpeechRecognition';
import { MeasurementUnit, cmToDisplayUnit, displayUnitToCm, formatMeasurement, parseMeasurementInput, roundToQuarter, spokenMeasurement, unitLabelKey } from '../utils/measurementUnits';
import { FractionPicker } from './ui/FractionPicker';
import ThobeFigureArt from './measurements/ThobeFigureArt';
import {
  FIELD_NOTE_MAX,
  fieldNoteOf,
  measurementHintKey,
  type MeasurementKey,
  type MeasurementZone,
} from '../constants/measurementFields';
import { fieldLabel, fieldValue, resolveMeasurementTemplate, withFieldValue, type TemplateField } from '../constants/measurementTemplate';
import { estimateFabricMeters, fabricInputFromMeasurements, metersToYards, type FabricEstimateSettings } from '../utils/fabricEstimate';
import { ZONE_LABEL_AT, thobeFieldAt } from './measurements/figurePositions';

interface ThobeMeasurementSelectorProps {
  values: Measurements;
  onChange: (values: Measurements) => void;
  readOnly?: boolean;
  measurementUnit: MeasurementUnit;
  /**
   * Staff screens only: shows how much fabric the thobe takes under the
   * figure, recomputed on every change. Leave it out on the customer form.
   */
  fabricEstimate?: { settings: FabricEstimateSettings; fabricWidthCm?: number | null };
  /**
   * Whether the seven advanced measurements are on screen
   * (seen-measurements-basic-advanced-task.md). Leave both out and the
   * selector decides by itself: open when any advanced value is stored, or
   * when this device last left it open.
   */
  showAdvanced?: boolean;
  onShowAdvancedChange?: (show: boolean) => void;
  /** Remember the open/closed choice on this device. Off on the customer's own link. */
  rememberAdvanced?: boolean;
  /**
   * A note field beside each measurement (staff only). Off on the customer's
   * own link: it neither shows nor sends the tailor's notes.
   */
  showNotes?: boolean;
  /**
   * The shop's measurement template (seen-measurement-templates-task.md):
   * its order, numbers, columns and its own measurements. Left out: today's
   * list, exactly.
   */
  template?: readonly TemplateField[];
}

/** This device's last choice for the advanced section. */
export const SHOW_ADVANCED_KEY = 'seen.measurements.showAdvanced';
function readShowAdvanced(): boolean {
  try { return localStorage.getItem(SHOW_ADVANCED_KEY) === '1'; } catch { return false; }
}
function writeShowAdvanced(show: boolean) {
  try { localStorage.setItem(SHOW_ADVANCED_KEY, show ? '1' : '0'); } catch { /* no storage: the choice lasts for this visit */ }
}

// A measurement's key: the list's (MeasurementKey), or the shop template's own.
type ThobePart = string;

/** Today's list, when the shop's template is not given. */
const DEFAULT_TEMPLATE = resolveMeasurementTemplate([], 'thobe');

export default function ThobeMeasurementSelector({
  values, onChange, readOnly = false, measurementUnit, fabricEstimate,
  showAdvanced: showAdvancedProp, onShowAdvancedChange, rememberAdvanced = true, showNotes = true,
  template = DEFAULT_TEMPLATE,
}: ThobeMeasurementSelectorProps) {
  const { t, i18n } = useTranslation();
  // The shop's measurements in its order (seen-measurement-templates-task.md):
  // a shop that changed nothing gets today's sixteen, with today's numbers.
  const { FIELD_OF, LIST_ORDER, ADVANCED_KEYS, ADVANCED, ZONE_OF, ZONE_KEYS, slotAtOf, extended } = useMemo(() => {
    const entered = template.filter((f) => f.slot > 0);
    const fieldOf = Object.fromEntries(entered.map((f) => [f.key, f])) as Record<ThobePart, TemplateField>;
    const advancedKeys = entered.filter((f) => f.tier === 'advanced').map((f) => f.key);
    const zoneOf = Object.fromEntries(entered.filter((f) => f.zone).map((f) => [f.key, f.zone as MeasurementZone])) as Record<ThobePart, MeasurementZone>;
    const zoneKeys = entered.reduce((acc, f) => {
      if (f.zone) (acc[f.zone] ||= []).push(f.key);
      return acc;
    }, {} as Record<MeasurementZone, ThobePart[]>);
    // Where a field's number sits (figurePositions.thobeFieldAt, shared with the figure view).
    const slotAtOf = thobeFieldAt;
    return {
      FIELD_OF: fieldOf, LIST_ORDER: entered.map((f) => f.key), ADVANCED_KEYS: advancedKeys, ADVANCED: new Set<string>(advancedKeys),
      ZONE_OF: zoneOf, ZONE_KEYS: zoneKeys, slotAtOf,
      // More than today's list: the columns may outgrow the drawing (task phase 4).
      extended: entered.length > 16 || entered.some((f) => f.kind !== 'builtin'),
    };
  }, [template]);
  const FIRST_ADVANCED = ADVANCED_KEYS[0];
  const storedOf = (part: ThobePart): number => (FIELD_OF[part] ? fieldValue(values, FIELD_OF[part]) : Number((values as Record<string, unknown>)[part]) || 0);
  const labelOf = (part: ThobePart) => (FIELD_OF[part] ? fieldLabel(FIELD_OF[part], t, i18n.language) : part);
  const fieldsInColumn = (column: 'start' | 'end', tier: 'basic' | 'advanced') =>
    template.filter((f) => f.slot > 0 && f.column === column && f.tier === tier).map((f) => f.key);
  const advancedHasValues = (): boolean =>
    ADVANCED_KEYS.some((key) => storedOf(key) > 0 || fieldNoteOf(values, key as MeasurementKey) !== '');
  const highlightColor = "#0F6E96";
  const estimatedMeters = fabricEstimate && !readOnly
    ? estimateFabricMeters(
        fabricInputFromMeasurements(values, fabricEstimate.fabricWidthCm),
        fabricEstimate.settings
      )
    : null;
  const [activePart, setActivePart] = useState<ThobePart | null>(null);
  const [isInstructionMode, setIsInstructionMode] = useState(false);
  const [activeHint, setActiveHint] = useState<ThobePart | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const noteRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  // The fraction strip floats under the focused card, or above it when the
  // screen has no room below (task file 3).
  const [stripAbove, setStripAbove] = useState(false);
  const placeStrip = (input: HTMLElement) => {
    const card = input.closest('[id^="thobe-field-"]');
    const bottom = card?.getBoundingClientRect().bottom ?? 0;
    if (typeof window === 'undefined' || window.innerHeight <= 0) return setStripAbove(false);
    // The room below ends at the window, or sooner at the edge of the form
    // that scrolls it (a modal): the strip went under that edge for the last
    // measurement (seen-merchant-trial-test-2026-11-26.md, phase 4).
    let limit = window.innerHeight;
    for (let el = card?.parentElement; el; el = el.parentElement) {
      const oy = window.getComputedStyle(el).overflowY;
      if (oy === 'auto' || oy === 'scroll' || oy === 'hidden') { limit = Math.min(limit, el.getBoundingClientRect().bottom); break; }
    }
    setStripAbove(limit - bottom < 72);
  };
  // A note grows to its text, up to two lines.
  const fitNote = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) el.style.height = `${Math.min(el.scrollHeight, 64)}px`;
  };
  const advancedButtonRef = useRef<HTMLButtonElement | null>(null);
  // Which input of the active card has focus: the fraction strip is for the value only.
  const [activeTarget, setActiveTarget] = useState<'value' | 'note'>('value');
  const activeZone = activePart ? ZONE_OF[activePart] : null;
  // What the person is typing in the focused field, as typed ("20 3/4"); the
  // stored value follows every readable keystroke. dirty: typed in, so on
  // leaving the field the value is rounded to the nearest quarter. An old
  // value only looked at is left exactly as stored.
  const [draft, setDraft] = useState<{ part: ThobePart; text: string; dirty: boolean } | null>(null);
  // "Rounded to 20 ¾", under the field just left, for a moment.
  const [roundedNote, setRoundedNote] = useState<{ part: ThobePart; text: string } | null>(null);
  useEffect(() => {
    if (!roundedNote) return;
    const timer = setTimeout(() => setRoundedNote(null), 2500);
    return () => clearTimeout(timer);
  }, [roundedNote]);
  const fractionWords = {
    quarter: t('measurements.fraction_quarter'),
    half: t('measurements.fraction_half'),
    threeQuarters: t('measurements.fraction_three_quarters'),
  };

  // The advanced section. Open when the parent says so; otherwise when the
  // person opened or closed it here, else when any advanced value is stored
  // (question 1: stored data is never out of sight) or this device last left
  // it open (question 2).
  const advancedFilled = ADVANCED_KEYS.filter((key) => storedOf(key) > 0).length;
  const [rememberedOpen] = useState(() => (rememberAdvanced ? readShowAdvanced() : false));
  const [ownChoice, setOwnChoice] = useState<boolean | null>(null);
  const showAdvanced = showAdvancedProp ?? ownChoice ?? (advancedHasValues() || rememberedOpen);
  const [focusAfterOpen, setFocusAfterOpen] = useState<ThobePart | null>(null);
  const setShowAdvanced = (show: boolean, focus?: ThobePart) => {
    if (showAdvancedProp === undefined) setOwnChoice(show);
    onShowAdvancedChange?.(show);
    if (rememberAdvanced) writeShowAdvanced(show);
    if (show && focus) setFocusAfterOpen(focus);
  };
  // After opening, focus goes to the field asked for (the first advanced one
  // from the button, or the one whose zone was pressed on the drawing).
  useEffect(() => {
    if (!focusAfterOpen || !showAdvanced) return;
    inputRefs.current[focusAfterOpen]?.focus();
    setActivePart(focusAfterOpen);
    setFocusAfterOpen(null);
  }, [focusAfterOpen, showAdvanced]);
  const isShown = (key: ThobePart) => showAdvanced || !ADVANCED.has(key);
  const readOnlyNotes = readOnly
    ? template.map((f) => ({ key: f.key, label: fieldLabel(f, t, i18n.language), note: fieldNoteOf(values, f.key as MeasurementKey) })).filter((row) => row.note)
    : [];

  // A zone shared by two fields (the two sleeve lengths, the two neck widths)
  // sends focus to whichever of them is still empty.
  const handleZoneClick = (zone: MeasurementZone) => {
    if (readOnly) return;
    const shown = ZONE_KEYS[zone].filter(isShown);
    // A zone whose fields are all advanced, while they are hidden: open the
    // section and go to its field.
    if (shown.length === 0) {
      setShowAdvanced(true, ZONE_KEYS[zone][0]);
      return;
    }
    const target = shown.find((key) => !storedOf(key)) ?? shown[0];
    setActivePart(target);
    inputRefs.current[target]?.focus();
  };

  const zoneProps = (zone: MeasurementZone) => ({
    id: `part-${zone}`,
    className: "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand",
    role: "button",
    tabIndex: -1,
    // A shortcut on the drawing to its field in the list beside it (48px): the
    // equivalent control of WCAG 2.5.8, so a thin line here may stay thin.
    'data-equivalent-target': 'true',
    'aria-label': (ZONE_KEYS[zone] || []).filter((key) => readOnly || isShown(key)).map(labelOf).join(' / ')
      || (ZONE_KEYS[zone] || []).map(labelOf).join(' / '),
    onClick: () => handleZoneClick(zone),
    animate: { opacity: activeZone && activeZone !== zone ? 0.3 : 1 },
  });
  const isOn = (zone: MeasurementZone) => activeZone === zone;
  const zoneFill = (zone: MeasurementZone) => (isOn(zone) ? `${highlightColor}33` : 'transparent');
  const zoneStroke = (zone: MeasurementZone, idle = '#94a3b8') => (isOn(zone) ? highlightColor : idle);

  const storeValue = (part: ThobePart, displayValue: number) => {
    if (readOnly) return;
    const cm = displayUnitToCm(Math.max(0, displayValue), measurementUnit);
    const field = FIELD_OF[part];
    // A list key is written as it always was; the template's own go to measurements.custom.
    onChange(field && field.storage === 'custom' ? withFieldValue(values, field, cm) : { ...values, [part]: cm });
  };

  const handleFocus = (part: ThobePart) => {
    setActivePart(part);
    setActiveTarget('value');
    setRoundedNote(null);
    setDraft({ part, text: formatMeasurement(storedOf(part), measurementUnit), dirty: false });
  };
  const handleType = (part: ThobePart, text: string) => {
    if (readOnly) return;
    setDraft({ part, text, dirty: true });
    const parsed = parseMeasurementInput(text);
    if (parsed !== null) storeValue(part, parsed);
  };
  // Leaving the field: what was typed goes to the nearest quarter (2.2/4), and
  // says so if that changed it. Unreadable text falls back to the last value.
  const handleLeave = (part: ThobePart) => {
    if (draft?.part === part && draft.dirty) {
      const parsed = parseMeasurementInput(draft.text);
      if (parsed !== null && parsed > 0) {
        const quarter = roundToQuarter(parsed);
        if (quarter !== parsed) {
          storeValue(part, quarter);
          setRoundedNote({ part, text: t('measurements.rounded_to', { value: formatMeasurement(displayUnitToCm(quarter, measurementUnit), measurementUnit) }) });
        }
      }
    }
    setDraft((d) => (d?.part === part ? null : d));
  };
  // A note per measurement: one line, at most 80 characters, trimmed on
  // leaving the field; an empty note is removed.
  const setNote = (part: ThobePart, text: string) => {
    if (readOnly) return;
    const notes: Record<string, string> = { ...((values as { fieldNotes?: Record<string, string> }).fieldNotes || {}) };
    if ((notes[part] || '') === text) return;
    if (text) notes[part] = text.slice(0, FIELD_NOTE_MAX); else delete notes[part];
    onChange({ ...values, fieldNotes: Object.keys(notes).length ? notes : undefined } as Measurements);
  };

  // Enter moves to the next measurement's value in list order (Shift+Enter
  // to the previous), never submits the form. After the last basic one:
  // the first advanced one when open, otherwise the advanced button.
  const navOrder = LIST_ORDER.filter((key) => isShown(key));
  const handleEnter = (e: React.KeyboardEvent<HTMLElement>, part: ThobePart) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.stopPropagation();
    const index = navOrder.indexOf(part);
    const target = e.shiftKey ? navOrder[index - 1] : navOrder[index + 1];
    if (!target) {
      if (!e.shiftKey) advancedButtonRef.current?.focus();
      return;
    }
    if (!e.shiftKey && !showAdvanced && FIELD_OF[target]?.tier === 'advanced') {
      advancedButtonRef.current?.focus();
      return;
    }
    const next = inputRefs.current[target];
    if (!next) return;
    next.focus();
    next.select();
    next.scrollIntoView?.({ block: 'nearest' });
  };

  const pickFraction = (part: ThobePart, displayValue: number) => {
    storeValue(part, displayValue);
    setDraft({ part, text: formatMeasurement(displayUnitToCm(displayValue, measurementUnit), measurementUnit), dirty: false });
  };


  // One measurement's card (seen-measurements-layout-fix-task.md 3): the same
  // in both columns and on a phone. Number and name; a framed 48px box for
  // the value with its unit; the note under it, full width.
  const cardFor = (part: ThobePart) => {
    const { tier, slot, required, kind } = FIELD_OF[part];
    const isActive = activePart === part;
    const valueFocused = isActive && activeTarget === 'value';
    const stored = storedOf(part);
    const note = fieldNoteOf(values, part as MeasurementKey);
    const hintOpen = isInstructionMode && activeHint === part;
    const hidden = !isShown(part);
    const label = labelOf(part);
    const shownText = draft?.part === part ? draft.text : formatMeasurement(stored, measurementUnit);
    const typedValue = draft?.part === part ? parseMeasurementInput(draft.text) : null;
    const isLast = part === navOrder[navOrder.length - 1];
    return (
      <div
        key={part}
        id={`thobe-field-${part}`}
        data-slot={slot}
        // Hidden, not removed: the button's aria-controls points at it, and the value stays in the form.
        hidden={hidden}
        onBlur={(e) => {
          // Keep the field active while focus moves inside the card (value, note, fraction buttons).
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            handleLeave(part);
            setActivePart(null);
          }
        }}
        className={cn(
          "relative flex flex-col gap-2 rounded-[8px] border bg-surface p-3 transition-colors",
          tier === 'advanced' && "motion-safe:animate-[seen-enter-fade_200ms_cubic-bezier(.2,.8,.2,1)]",
          isActive ? "z-10 border-brand" : "border-border hover:border-[var(--seen-neutral-500)]"
        )}
      >
        <div className="flex min-w-0 items-start gap-2">
          <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-[#EBEDEF] font-heading text-sm font-bold leading-none text-content tabular-nums">
            {slot}
          </span>
          <label htmlFor={`thobe-part-${part}`} className="min-w-0 flex-1 break-words font-sans text-base font-medium leading-6 text-content">
            {label}
            {required && <span aria-hidden="true" className="ms-1 text-danger">*</span>}
          </label>
          {stored > 0 && <span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand" />}
          {isInstructionMode && kind === 'builtin' && (
            <button
              type="button"
              tabIndex={-1}
              aria-label={t('measurements.instructions_mode')}
              aria-expanded={hintOpen}
              onClick={(e) => { e.stopPropagation(); setActiveHint(hintOpen ? null : part); }}
              className={cn("shrink-0 rounded-full transition-colors text-warning", hintOpen ? "bg-warning/10" : "hover:bg-warning/10")}
            >
              <Lightbulb size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            id={`thobe-part-${part}`}
            ref={(el) => { inputRefs.current[part] = el; }}
            // Text, not number: the value reads "20 ¾", and a person may type
            // "20 3/4", "20¾", "٢٠٫٧٥" or "20,5" (measurementUnits.parseMeasurementInput).
            // Range checks stay in the zod schema and on the server.
            type="text"
            inputMode="decimal"
            enterKeyHint={isLast && !showNotes ? 'done' : 'next'}
            dir="ltr"
            autoComplete="off"
            value={shownText}
            aria-description={stored > 0 && !valueFocused ? `${spokenMeasurement(stored, measurementUnit, fractionWords)} ${t(unitLabelKey(measurementUnit))}` : undefined}
            aria-required={required || undefined}
            onChange={(e) => handleType(part, e.target.value)}
            onFocus={(e) => { handleFocus(part); placeStrip(e.currentTarget); }}
            onKeyDown={(e) => handleEnter(e, part)}
            placeholder="—"
            className={cn(
              "h-12 min-h-0 w-32 shrink-0 rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-2 text-center font-heading text-[22px] font-bold leading-none text-content tabular-nums",
              "placeholder:text-content-muted/50 focus:border-brand focus:outline-none focus:ring-0 focus-visible:shadow-[0_0_0_2px_#FFFFFF,0_0_0_4px_var(--seen-blue-600)]"
            )}
          />
          <span className="text-sm text-content-muted">{t(unitLabelKey(measurementUnit))}</span>
        </div>

        {showNotes && (
          <textarea
            id={`thobe-note-${part}`}
            ref={(el) => { noteRefs.current[part] = el; fitNote(el); }}
            rows={1}
            enterKeyHint={isLast ? 'done' : 'next'}
            dir="auto"
            autoComplete="off"
            maxLength={FIELD_NOTE_MAX}
            value={note}
            placeholder={t('measurements.field_note_optional')}
            aria-label={t('measurements.field_note_label', { name: label })}
            onChange={(e) => { setNote(part, e.target.value); fitNote(e.currentTarget); }}
            onFocus={() => { setActivePart(part); setActiveTarget('note'); }}
            onBlur={(e) => setNote(part, e.target.value.trim())}
            onKeyDown={(e) => handleEnter(e, part)}
            // One line, two when the note is long -- wrapped, never cut with dots.
            className="block min-h-10 w-full resize-none overflow-hidden rounded-none border-0 border-b border-border bg-transparent px-0.5 py-2 text-base font-normal leading-6 text-content placeholder:text-content-muted/70 focus:border-brand focus:outline-none focus:ring-0 focus-visible:shadow-none"
          />
        )}

        {(valueFocused || hintOpen || roundedNote?.part === part) && (
          // Floats just outside the card -- under it, or above it when the
          // screen has no room below -- so it never covers this card's note
          // and the other cards never move. preventDefault keeps focus in
          // the value while a fraction is tapped.
          <div
            className={cn("absolute start-0 z-20 flex w-max max-w-[calc(100vw-2rem)] flex-col gap-1", stripAbove ? "bottom-full mb-1" : "top-full mt-1")}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
          >
            {hintOpen && (
              <p className="w-56 max-w-full rounded-[8px] border border-warning/30 bg-surface p-2 text-sm font-medium leading-relaxed text-warning shadow-[var(--seen-shadow-float)]">
                {t(measurementHintKey(part as MeasurementKey))}
              </p>
            )}
            {valueFocused && (
              <FractionPicker
                value={typedValue ?? (stored ? cmToDisplayUnit(stored, measurementUnit) : 0)}
                onSelect={(newValue) => pickFraction(part, newValue)}
                className="gap-1 rounded-[8px] border border-border bg-surface p-1 shadow-[var(--seen-shadow-float)]"
                buttonClassName="h-11 w-11 rounded-[8px] text-lg"
                buttonTabIndex={-1}
              />
            )}
            {!isActive && roundedNote?.part === part && (
              <p role="status" className="rounded-[8px] border border-border bg-surface px-2 py-1 text-sm text-content-muted shadow-[var(--seen-shadow-float)]">
                <bdi>{roundedNote.text}</bdi>
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-measurement-selector className={cn(
      "@container bg-surface rounded-2xl border border-border w-full",
      readOnly ? "flex flex-col items-center p-4 sm:p-8 max-w-md mx-auto" : "p-3 sm:p-5"
    )}>
      {!readOnly && (
        <div className="pb-3 mb-3 border-b border-border flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-black text-content">{t('measurements.visual_selector_title')}</h2>
            <p className="text-sm text-content-muted font-bold truncate">{t('measurements.visual_selector_desc')}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isSpeechRecognitionSupported() && (
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="min-h-[40px] flex items-center justify-center gap-1.5 px-3 rounded-xl border border-brand/30 bg-brand/5 text-brand text-sm font-bold hover:bg-brand/10 transition-colors"
              >
                <Mic size={16} /> <span className="hidden sm:inline">{t('measurements.voice_fill_button', 'تعبئة المقاسات بالصوت')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsInstructionMode(!isInstructionMode)}
              title={t('measurements.instructions_mode')}
              aria-pressed={isInstructionMode}
              className={cn("min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl transition-colors", isInstructionMode ? "bg-[var(--seen-warning-bg)] text-warning" : "bg-surface-muted text-content-muted hover:bg-border")}
            >
              <Lightbulb size={20} />
            </button>
          </div>
        </div>
      )}
      {wizardOpen && (
        <VoiceMeasurementWizard values={values} onChange={onChange} onClose={() => setWizardOpen(false)} measurementUnit={measurementUnit} includeAdvanced={showAdvanced} />
      )}

      <div
        // By the selector's own width (a container query), not the window's:
        // with the assistant open on a 14" laptop it falls back to one column.
        // From 760px: [1-5] [thobe] [6-9], the field columns 260-320px, each
        // from the top; the drawing the rest (at least 200px), as tall as the
        // longer column and centred. Narrower: the drawing, then 1-9.
        className={cn(
          !readOnly && "grid grid-cols-1 gap-3 @min-[760px]:grid-cols-[minmax(260px,320px)_minmax(200px,1fr)_minmax(260px,320px)] @min-[760px]:gap-x-4",
          // The drawing never narrower than 240px once the shop added measurements.
          !readOnly && extended && "@min-[760px]:grid-cols-[minmax(260px,320px)_minmax(240px,1fr)_minmax(260px,320px)]",
          readOnly && "w-full"
        )}
      >
      {/* Interactive SVG Section */}
      <div className={cn(
        "relative w-full mx-auto flex flex-col items-center select-none touch-none",
        readOnly ? "max-w-[400px]" : "@min-[760px]:col-start-2 @min-[760px]:row-start-1 @min-[760px]:h-full @min-[760px]:min-h-0 @min-[760px]:justify-center @min-[760px]:[contain:size]",
        // More fields than the drawing's height: the columns scroll by, the drawing stays (task phase 4).
        extended && !readOnly && "@min-[760px]:sticky @min-[760px]:top-0 @min-[760px]:h-auto @min-[760px]:max-h-[80vh] @min-[760px]:self-start @min-[760px]:[contain:none]"
      )}>
        <ThobeFigureArt
          className={cn("w-auto max-w-full h-auto", readOnly ? "max-h-[70vh]" : "max-h-[28vh] @min-[760px]:max-h-full @min-[760px]:min-h-0 @min-[760px]:flex-1")}
          dim={!!activePart}
          zoneProps={zoneProps}
          isOn={isOn}
          zoneFill={zoneFill}
          zoneStroke={zoneStroke}
          highlightColor={highlightColor}
        >
          {/* Each measurement's number beside its part (question 2): the box
              on screen and the place on the thobe carry the same number. */}
          {!readOnly && template.filter((f) => f.slot > 0 && isShown(f.key)).map((f) => {
            const at = slotAtOf(f);
            if (!at) return null;
            const on = activePart === f.key;
            return (
              <g key={`slot-${f.key}`} aria-hidden="true" className="pointer-events-none">
                <circle cx={at.x} cy={at.y} r="10" fill={on ? highlightColor : '#FFFFFF'} stroke={on ? highlightColor : '#0E2A42'} strokeWidth="1.5" />
                <text x={at.x} y={at.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={on ? '#FFFFFF' : '#0E2A42'} style={{ fontVariantNumeric: 'tabular-nums' }}>{f.slot}</text>
              </g>
            );
          })}

          {/* Value labels. While editing, only the active field's; sixteen at
              once would bury the drawing. Read-only shows one per zone. */}
          <AnimatePresence>
            {(readOnly
              ? (Object.keys(ZONE_KEYS) as MeasurementZone[]).map((zone) => ({
                  zone,
                  key: ZONE_KEYS[zone].find((k) => storedOf(k) > 0),
                }))
              : [{ zone: activeZone, key: activePart }]
            ).map(({ zone, key }) => {
              const val = key ? storedOf(key) : 0;
              if (!zone || !key || !(val > 0)) return null;
              const coords = ZONE_LABEL_AT[zone];
              return (
                <motion.g
                  key={`label-${zone}`}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="pointer-events-none"
                >
                  <rect
                    x={coords.x - 30} y={coords.y - 15}
                    width="60" height="30" rx="15"
                    fill={highlightColor}
                    style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.1))' }}
                  />
                  <text x={coords.x} y={coords.y + 5} textAnchor="middle" fill="white" fontSize="16" fontWeight="700" direction="ltr" style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {/* Isolated left-to-right, so ¾ stays after the 20 in Arabic. */}
                    {`\u2066${formatMeasurement(val, measurementUnit)}\u2069`}
                  </text>
                </motion.g>
              );
            })}
          </AnimatePresence>
        </ThobeFigureArt>

        {fabricEstimate && !readOnly && (
          <p role="status" className="mt-2 text-center text-sm font-black text-brand select-text" dir="auto">
            {estimatedMeters === null
              ? <span className="text-sm font-bold text-content-muted">{t('measurements.fabric_estimate_missing')}</span>
              : t('measurements.fabric_estimate_line', { meters: estimatedMeters.toFixed(2), yards: metersToYards(estimatedMeters).toFixed(2) })}
          </p>
        )}
        <div className={readOnly ? "mt-8" : "mt-2"}>
          <Branding className="shrink-0 opacity-70 transition-opacity hover:opacity-100" />
        </div>
      </div>

      {/* The founder's order (seen-measurements-layout-fix-task.md): 1-5 in
          the start column (the right in Arabic), 6-9 in the other, each
          from the top; the drawing between them. On a phone: the drawing,
          then 1-9 in one column. DOM order is the order, so Tab follows it. */}
      {!readOnly && (
        <div className="flex flex-col gap-3 @min-[760px]:col-start-1 @min-[760px]:row-start-1 @min-[760px]:self-start" data-column="start">
          {fieldsInColumn('start', 'basic').map(cardFor)}
        </div>
      )}
      {!readOnly && (
        <div className="flex flex-col gap-3 @min-[760px]:col-start-3 @min-[760px]:row-start-1 @min-[760px]:self-start" data-column="end">
          {fieldsInColumn('end', 'basic').map(cardFor)}
        </div>
      )}
      </div>

      {!readOnly && (
        // A secondary button: the one primary button on the screen is saving.
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            ref={advancedButtonRef}
            aria-expanded={showAdvanced}
            aria-controls={ADVANCED_KEYS.map((key) => `thobe-field-${key}`).join(' ')}
            onClick={() => setShowAdvanced(!showAdvanced, showAdvanced ? undefined : FIRST_ADVANCED)}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-[8px] border border-[var(--seen-neutral-500)] bg-surface px-4 font-sans text-base font-semibold text-content hover:bg-surface-muted @min-[760px]:w-auto"
          >
            <span>{showAdvanced ? t('measurements.advanced_hide') : t('measurements.advanced_show')}</span>
            {advancedFilled > 0 ? (
              <span className="rounded-full bg-[#DAF1FF] px-2 text-sm font-medium leading-6 text-brand">{t('measurements.advanced_filled', { count: advancedFilled })}</span>
            ) : (
              <span className="rounded-full bg-surface-muted px-2 text-sm font-medium leading-6 text-content-muted tabular-nums">{ADVANCED_KEYS.length}</span>
            )}
            <ChevronDown size={18} aria-hidden="true" className={cn('shrink-0 transition-transform duration-200 motion-reduce:transition-none', showAdvanced && 'rotate-180')} />
          </button>
        </div>
      )}

      {!readOnly && (
        // The advanced ones in their own section under the drawing, the same
        // columns and rule: 10-13 at the start, 14-16 at the end (question 1).
        // The basic cards above never move when it opens or closes.
        <section
          hidden={!showAdvanced}
          aria-label={t('measurements.advanced_show')}
          className="mt-3 grid grid-cols-1 gap-3 @min-[760px]:grid-cols-[minmax(260px,320px)_minmax(200px,1fr)_minmax(260px,320px)] @min-[760px]:gap-x-4"
        >
          <h3 className="font-sans text-base font-semibold text-content @min-[760px]:col-span-3">{t('measurements.advanced_show')}</h3>
          <div className="flex flex-col gap-3 @min-[760px]:col-start-1" data-column="start">
            {fieldsInColumn('start', 'advanced').map(cardFor)}
          </div>
          <div className="flex flex-col gap-3 @min-[760px]:col-start-3" data-column="end">
            {fieldsInColumn('end', 'advanced').map(cardFor)}
          </div>
        </section>
      )}

      {readOnly && readOnlyNotes.length > 0 && (
        // Read-only: the drawing shows the values; the notes are listed under it.
        <ul className="mt-4 w-full space-y-1 text-sm">
          {readOnlyNotes.map((row) => (
            <li key={row.key} className="flex gap-2">
              <span className="shrink-0 font-medium text-content">{row.label}:</span>
              <span className="min-w-0 break-words text-content-muted">{row.note}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
