import React from 'react';
import ThobeFigureBoard from '../measurements/ThobeFigureBoard';
import DressArt from '../measurements/DressArt';
import { StyleDrawing } from '../measurements/styleDrawings';
import type { MeasurementSheetData, SheetLabel } from './measurementSheetData';

/**
 * The measurement sheet on paper (seen-measurement-templates-task.md, phase 6):
 * two A4 portrait pages at 96 dpi (794 x 1123 px, 12 mm margins), black on
 * white for any printer, no text under 15 px (11 pt). Page one: the shop,
 * the customer, the drawing with each measurement's number, and the list --
 * both names, the value or a line to write on, the tailor's note; then
 * notes. Page two: the tailoring options, each with its drawing and a box
 * to tick (ticked on a filled sheet). Rendered off screen and captured as
 * images (measurementSheetExport.ts), so Arabic stays joined.
 */
export const SHEET_PAGE_WIDTH = 794;
export const SHEET_PAGE_HEIGHT = 1123;
const MARGIN = 45; // 12 mm

const pageStyle = (margin: number): React.CSSProperties => ({
  width: SHEET_PAGE_WIDTH - (MARGIN - margin) * 2, minHeight: margin ? SHEET_PAGE_HEIGHT : undefined, padding: margin, boxSizing: 'border-box',
  background: '#fff', color: '#000', fontSize: 15, lineHeight: 1.35,
  fontFamily: "'Tajawal', 'Noto Naskh Arabic', 'Noto Nastaliq Urdu', system-ui, 'Segoe UI', Tahoma, sans-serif",
});
const line = '1px solid #000';

// The thobe drawing's greys and fills would print faint: on paper it is a black outline.
const FIGURE_CSS = `
.seen-sheet-figure svg path:not([stroke="transparent"]), .seen-sheet-figure svg line,
.seen-sheet-figure svg circle, .seen-sheet-figure svg ellipse, .seen-sheet-figure svg polyline {
  stroke: #000 !important; fill: none !important; }
.seen-sheet-figure svg [stroke="transparent"] { display: none; }
.seen-sheet-figure svg { color: #000; width: 100%; height: auto; display: block; }`;

function Both({ label, strong, size = 15 }: { label: SheetLabel; strong?: boolean; size?: number }) {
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

function Header({ data, compact }: { data: MeasurementSheetData; compact?: boolean }) {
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
        {(compact ? info.slice(0, 1) : info).map(([label, value, width]) => (
          <div key={label.ar} style={{ display: 'flex', alignItems: 'flex-end', gap: 6 }}>
            <Both label={label} />
            <span style={{ fontWeight: 800 }}>:</span>
            {value ? <span style={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{value}</span> : <Blank width={width} />}
          </div>
        ))}
      </div>
    </header>
  );
}

function Figure({ data }: { data: MeasurementSheetData }) {
  return (
    <div className="seen-sheet-figure" style={{ position: 'relative', width: 230 }}>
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
function ThobeOnPaper({ data, width }: { data: MeasurementSheetData; width: number }) {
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

function FieldList({ data }: { data: MeasurementSheetData }) {
  return (
    <ol style={{ flex: 1, listStyle: 'none', margin: 0, padding: 0 }}>
      {data.fields.map((f) => (
        <li key={f.key} data-field={f.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '5px 0', borderBottom: '1px dotted #000' }}>
          <span style={{ width: 26, fontWeight: 800 }}>{f.n}.</span>
          <span style={{ flex: 1 }}>
            <Both label={f.label} />
            {f.note && <span style={{ display: 'block', fontStyle: 'italic' }}>{f.note}</span>}
          </span>
          {f.value
            ? <span dir="ltr" style={{ width: 100, boxSizing: 'border-box', textAlign: 'center', fontSize: 18, fontWeight: 800, border: line, padding: '2px 6px' }}>{f.value}</span>
            : <span style={{ width: 100, boxSizing: 'border-box', height: 30, border: line }} />}
        </li>
      ))}
    </ol>
  );
}

function Notes({ data }: { data: MeasurementSheetData }) {
  return (
    <div style={{ marginTop: 16 }}>
      <Both label={data.text.notes} strong />
      <div style={{ border: line, height: 110, marginTop: 6 }} />
    </div>
  );
}

/**
 * `margin`: the page's own 12 mm (the PDF), or 0 when printing -- the A4
 * print document adds its 6 mm page margin and 6 mm padding itself.
 * The thobe: page one the drawing with the values on it, page two the list
 * (both languages, the notes), page three the options. The dress: page one
 * the drawing with numbers beside the list, page two the options.
 */
export default function MeasurementSheet({ data, margin = MARGIN }: { data: MeasurementSheetData; margin?: number }) {
  const page = pageStyle(margin);
  return (
    <div dir="rtl" lang="ar">
      <style>{FIGURE_CSS}</style>
      {data.set === 'womens' ? (
        <section data-sheet-page="1" style={page}>
          <Header data={data} />
          <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
            <Figure data={data} />
            <FieldList data={data} />
          </div>
          <Notes data={data} />
        </section>
      ) : (
        <>
          <section data-sheet-page="1" style={page}>
            <Header data={data} />
            <ThobeOnPaper data={data} width={SHEET_PAGE_WIDTH - 2 * MARGIN} />
          </section>
          <section data-sheet-page="2" style={page}>
            <Header data={data} compact />
            <FieldList data={data} />
            <Notes data={data} />
          </section>
        </>
      )}
      <section data-sheet-page={data.set === 'womens' ? '2' : '3'} style={page}>
        <Header data={data} compact />
        <h2 style={{ margin: '0 0 10px', fontSize: 18 }}><Both label={data.text.options} strong size={18} /></h2>
        <div style={{ columnCount: 2, columnGap: 22 }}>
          {data.groups.map((g) => (
            <div key={g.key} style={{ breakInside: 'avoid', marginBottom: 12, border: line, padding: 8 }}>
              <div style={{ marginBottom: 6 }}><Both label={g.label} strong /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {g.options.map((o) => (
                  <div key={o.id} data-option={`${g.key}.${o.id}`} data-chosen={o.chosen || undefined} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{
                      width: 18, height: 18, flex: '0 0 18px', border: '2px solid #000', background: o.chosen ? '#000' : '#fff',
                      color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 900,
                    }}>{o.chosen ? '✓' : ''}</span>
                    {o.imageUrl
                      ? <img src={o.imageUrl} alt="" crossOrigin="anonymous" style={{ width: 40, height: 40, objectFit: 'cover' }} />
                      : <StyleDrawing group={g.key} option={o} size={40} />}
                    <Both label={o.label} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
