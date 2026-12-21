import React from 'react';
import ThobeFigureBoard from '../measurements/ThobeFigureBoard';
import DressArt from '../measurements/DressArt';
import { StyleDrawing } from '../measurements/styleDrawings';
import type { MeasurementSheetData, SheetField, SheetGroup, SheetLabel } from './measurementSheetData';

/**
 * The measurement sheet's parts on paper (seen-measurement-templates-task.md,
 * phase 6; split into blocks by seen-order-sheet-untaxed-invoice-task.md):
 * black on white for any printer, no text under 15 px (11 pt).
 */
export const line = '1px solid #000';

// The thobe drawing's greys and fills would print faint: on paper it is a black outline.
export const FIGURE_CSS = `
.seen-sheet-figure svg path:not([stroke="transparent"]), .seen-sheet-figure svg line,
.seen-sheet-figure svg circle, .seen-sheet-figure svg ellipse, .seen-sheet-figure svg polyline {
  stroke: #000 !important; fill: none !important; }
.seen-sheet-figure svg [stroke="transparent"] { display: none; }
.seen-sheet-figure svg { color: #000; width: 100%; height: auto; display: block; }`;

export function Both({ label, strong, size = 15 }: { label: SheetLabel; strong?: boolean; size?: number }) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', fontWeight: strong ? 800 : 600, fontSize: size, whiteSpace: 'nowrap' }}>
      <span>{label.ar}</span>
      {label.second && label.second !== label.ar && <span dir="auto" style={{ fontWeight: 500, fontSize: Math.max(15, size - 3) }}>{label.second}</span>}
    </span>
  );
}

function Blank({ width }: { width: number | string }) {
  return <span style={{ display: 'inline-block', width, borderBottom: line, height: 22 }} />;
}

/** The shop, the title, the customer; `compact` (the pages after the first) the customer alone. The piece when the order has several. */
export function Header({ data, compact }: { data: MeasurementSheetData; compact?: boolean }) {
  const info: [SheetLabel, string, number][] = [
    [data.text.customer, data.customerName, 220],
    [data.text.order, data.orderNumber, 90],
    [data.text.date, data.date, 110],
    [data.text.unit, `${data.unit.ar}${data.unit.second && data.unit.second !== data.unit.ar ? ` (${data.unit.second})` : ''}`, 90],
  ];
  return (
    <header style={{ borderBottom: '2px solid #000', paddingBottom: 10, marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {data.logoUrl && <img src={data.logoUrl} alt="" crossOrigin="anonymous" style={{ width: 56, height: 56, objectFit: 'contain' }} />}
        <div style={{ flex: 1, fontSize: 22, fontWeight: 800 }}>{data.shopName}</div>
        <Both label={data.text.title} strong size={compact ? 18 : 22} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 28, rowGap: 10, marginTop: 10 }}>
        {(compact ? info.slice(0, 2) : info).map(([label, value, width]) => (
          <div key={label.ar} style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
            <Both label={label} />
            <span style={{ fontWeight: 800 }}>:</span>
            {value ? <span style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{value}</span> : <Blank width={width} />}
          </div>
        ))}
      </div>
      {data.piece && (
        <div data-sheet-piece="" style={{ marginTop: 10, fontSize: 18, fontWeight: 800 }}>
          <Both label={data.piece} strong size={18} />
        </div>
      )}
    </header>
  );
}

export function Figure({ data }: { data: MeasurementSheetData }) {
  return (
    <div className="seen-sheet-figure" style={{ position: 'relative', width: 230, flex: '0 0 230px' }}>
      <DressArt />
      {data.fields.filter((f) => f.at).map((f) => (
        <span key={f.key} style={{
          position: 'absolute', left: `${f.at!.x * 100}%`, top: `${f.at!.y * 100}%`, transform: 'translate(-50%, -50%)',
          width: 26, height: 26, borderRadius: 13, border: '1.5px solid #000', background: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 800,
        }}>{f.n}</span>
      ))}
    </div>
  );
}

/** On paper: black ink on white, the measuring lines a 60% grey (the tokens the drawing reads, set here). */
const PAPER_TOKENS = {
  '--seen-ink-900': '#000000', '--seen-neutral-50': '#FFFFFF', '--seen-neutral-200': '#BDBDBD',
  '--seen-neutral-500': '#666666', '--seen-neutral-600': '#666666', '--seen-wash': '#EEEEEE', '--surface': '#FFFFFF', '--content': '#000000',
} as React.CSSProperties;

/**
 * The thobe with every value on its part (seen-figure-template-thobe-redesign-task.md, phase 4): a blank sheet's boxes empty to write in.
 * The filled sheet (the workshop's) draws the order's options on it (seen-thobe-tap-style-prefs-task.md, question 7); the blank one the usual thobe.
 */
export function ThobeOnPaper({ data, width }: { data: MeasurementSheetData; width: number }) {
  const chosen = data.kind === 'filled'
    ? Object.fromEntries(data.groups.flatMap((g) => g.options.filter((o) => o.chosen).map((o) => [g.key, o.id])))
    : null;
  return (
    <div style={PAPER_TOKENS} data-sheet-thobe="">
      <ThobeFigureBoard
        width={width}
        readOnly
        styleValues={chosen}
        emptyText={data.kind === 'blank' ? '' : '—'}
        idPrefix="sheet"
        fields={data.fields.filter((f) => f.at).map((f) => ({ field: f.field, label: f.label.ar, value: f.value, filled: !!f.value }))}
      />
    </div>
  );
}

/** One measurement's line: its number, both names, the tailor's note, the value or a box to write in. */
export function FieldRow({ f }: { f: SheetField }) {
  return (
    <li data-field={f.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '5px 0', borderBottom: '1px dotted #000' }}>
      <span style={{ width: 26, fontWeight: 800 }}>{f.n}.</span>
      <span style={{ flex: 1 }}>
        <Both label={f.label} />
        {f.note && <span style={{ display: 'block', fontStyle: 'italic' }}>{f.note}</span>}
      </span>
      {f.value
        ? <span dir="ltr" style={{ width: 100, boxSizing: 'border-box', textAlign: 'center', fontSize: 18, fontWeight: 800, border: line, padding: '2px 6px' }}>{f.value}</span>
        : <span style={{ width: 100, boxSizing: 'border-box', height: 30, border: line }} />}
    </li>
  );
}

export const listStyle: React.CSSProperties = { listStyle: 'none', margin: 0, padding: 0 };

export function Notes({ data }: { data: MeasurementSheetData }) {
  return (
    <div style={{ paddingTop: 16 }}>
      <Both label={data.text.notes} strong />
      <div style={{ border: line, height: 110, marginTop: 6 }} />
    </div>
  );
}

function OptionPicture({ group, option, size }: { group: SheetGroup['key']; option: SheetGroup['options'][number]; size: number }) {
  return option.imageUrl
    ? <img src={option.imageUrl} alt="" crossOrigin="anonymous" style={{ width: size, height: size, objectFit: 'cover' }} />
    : <StyleDrawing group={group} option={option} size={size} />;
}

/** A filled sheet's chosen option (question 3): its drawing, the group's name small, the option's name bold. */
export function ChosenCard({ group }: { group: SheetGroup }) {
  const o = group.options[0];
  return (
    <div data-option={`${group.key}.${o.id}`} data-chosen="true" style={{ border: line, padding: 8, display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      <span style={{ flex: '0 0 56px', display: 'flex', justifyContent: 'center' }}><OptionPicture group={group.key} option={o} size={56} /></span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
        <Both label={group.label} />
        <Both label={o.label} strong size={17} />
      </span>
    </div>
  );
}

/** The piece's extras and embroidery, one card; under them the photos of its «إضافات أخرى» (seen-order-inline-customer-task.md). */
export function ExtrasCard({ data }: { data: MeasurementSheetData }) {
  return (
    <div data-sheet-extras="" style={{ border: line, padding: 8 }}>
      <Both label={data.text.extras} strong />
      {data.extras.length > 0 && (
        <ul style={{ ...listStyle, marginTop: 4 }}>
          {data.extras.map((x) => <li key={x} style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{x}</li>)}
        </ul>
      )}
      {data.extraPhotos.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          {data.extraPhotos.map((src) => (
            <img key={src} src={src} alt="" crossOrigin="anonymous" width={64} height={64} style={{ width: 64, height: 64, objectFit: 'cover', border: line, borderRadius: 6 }} />
          ))}
        </div>
      )}
    </div>
  );
}

/** A blank sheet's group: every option with a box to tick by hand. */
export function OptionGroupBox({ group }: { group: SheetGroup }) {
  return (
    <div style={{ border: line, padding: 8 }}>
      <div style={{ marginBottom: 6 }}><Both label={group.label} strong /></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        {group.options.map((o) => (
          <div key={o.id} data-option={`${group.key}.${o.id}`} data-chosen={o.chosen || undefined} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{
              width: 18, height: 18, flex: '0 0 18px', border: '2px solid #000', background: o.chosen ? '#000' : '#fff',
              color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 900,
            }}>{o.chosen ? '✓' : ''}</span>
            <OptionPicture group={group.key} option={o} size={40} />
            <Both label={o.label} />
          </div>
        ))}
      </div>
    </div>
  );
}
