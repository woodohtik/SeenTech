import React from 'react';
import { fillText, type MeasurementSheetData, type SheetLabel } from './measurementSheetData';
import {
  Both, ChosenCard, ExtrasCard, FIGURE_CSS, FieldRow, Figure, Header, Notes, OptionGroupBox, ThobeOnPaper, listStyle,
} from './measurementSheetParts';

/**
 * The measurement sheet on paper (seen-measurement-templates-task.md, phase 6):
 * A4 portrait pages at 96 dpi (794 x 1123 px, 12 mm margins), rendered off
 * screen and captured as images (measurementSheetExport.tsx), so Arabic
 * stays joined.
 *
 * seen-order-sheet-untaxed-invoice-task.md, phase 1: the sheet is sections of
 * blocks -- the drawing, each measurement's line, the chosen options' cards
 * (three a row), each blank group (two a row), the notes. A block never
 * splits: measurementSheetLayout.ts measures them (`measuring`) and spreads
 * them over pages (`layout`) exactly one A4 tall; a section's next page has
 * a short head, «تابع: <the section> (2 من 2)».
 *
 * The thobe: the drawing with the values; the list with the chosen options
 * (filled) and the notes; a blank sheet's options. The dress: the drawing
 * beside the list (one under the other when the list is too long for a
 * page), the chosen options, the notes; a blank sheet's options.
 */
export const SHEET_PAGE_WIDTH = 794;
export const SHEET_PAGE_HEIGHT = 1123;
export const SHEET_MARGIN = 45; // 12 mm

/** Each section's pages, as the ids of their blocks. */
export type SheetLayout = Record<string, string[][]>;
interface SheetBlock { id: string; node: React.ReactNode }
interface SheetSection { key: string; head: 'full' | 'compact'; title: SheetLabel | null; name: SheetLabel; blocks: SheetBlock[] }

const chunk = <T,>(items: T[], size: number): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

function selectedBlocks(data: MeasurementSheetData): SheetBlock[] {
  if (data.kind !== 'filled') return [];
  const cards: React.ReactNode[] = data.groups.map((g) => <ChosenCard key={g.key} group={g} />);
  if (data.extras.length > 0 || data.extraPhotos.length > 0) cards.push(<ExtrasCard key="extras" data={data} />);
  return chunk(cards, 3).map((row, i) => ({
    id: `sel-${i}`,
    node: (
      <div style={{ paddingTop: i === 0 ? 16 : 0, paddingBottom: 10 }}>
        {i === 0 && <h2 style={{ margin: '0 0 8px', fontSize: 18 }}><Both label={data.text.selected_options} strong size={18} /></h2>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>{row}</div>
      </div>
    ),
  }));
}

const rowBlocks = (data: MeasurementSheetData): SheetBlock[] => data.fields.map((f) => ({
  id: `f:${f.key}`, node: <ol start={f.n} style={listStyle}><FieldRow f={f} /></ol>,
}));

function sheetSections(data: MeasurementSheetData, womensStacked: boolean): SheetSection[] {
  const contentWidth = SHEET_PAGE_WIDTH - 2 * SHEET_MARGIN;
  const notes: SheetBlock = { id: 'notes', node: <Notes data={data} /> };
  const out: SheetSection[] = [];
  if (data.set === 'womens') {
    const drawing: SheetBlock[] = womensStacked
      ? [{ id: 'figure', node: <div style={{ display: 'flex', justifyContent: 'center', paddingBottom: 12 }}><Figure data={data} /></div> }, ...rowBlocks(data)]
      : [{
        id: 'figure-list',
        node: (
          <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start' }}>
            <Figure data={data} />
            <ol style={{ ...listStyle, flex: 1 }}>{data.fields.map((f) => <FieldRow key={f.key} f={f} />)}</ol>
          </div>
        ),
      }];
    out.push({ key: 'main', head: 'full', title: null, name: data.text.measurements, blocks: [...drawing, ...selectedBlocks(data), notes] });
  } else {
    out.push({ key: 'figure', head: 'full', title: null, name: data.text.title, blocks: [{ id: 'thobe', node: <ThobeOnPaper data={data} width={contentWidth} /> }] });
    out.push({ key: 'list', head: 'compact', title: null, name: data.text.measurements, blocks: [...rowBlocks(data), ...selectedBlocks(data), notes] });
  }
  if (data.kind === 'blank') {
    out.push({
      key: 'options', head: 'compact', title: data.text.options, name: data.text.options,
      blocks: chunk(data.groups, 2).map((pair, i) => ({
        id: `gr-${i}`,
        node: (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 22, paddingBottom: 12, alignItems: 'start' }}>
            {pair.map((g) => <OptionGroupBox key={g.key} group={g} />)}
          </div>
        ),
      })),
    });
  }
  return out;
}

/** «تابع: <the section> (2 من 2)» in both languages. */
function continued(data: MeasurementSheetData, name: SheetLabel, n: number, total: number): SheetLabel {
  const fill = (text: string | null, section: string | null) => (text ? fillText(text, { section: section ?? '', n, total }) : null);
  return { ar: fill(data.text.continued.ar, name.ar) ?? '', second: fill(data.text.continued.second, name.second ?? name.ar) };
}

function SectionTitle({ label }: { label: SheetLabel }) {
  return <h2 style={{ margin: '0 0 10px', fontSize: 18 }}><Both label={label} strong size={18} /></h2>;
}

/**
 * `margin`: the page's own 12 mm, on paper and in the PDF alike (the print
 * document adds none of its own to this sheet). `measuring`: every section
 * on one page, not cut, with a hidden copy of a next page's head to measure.
 */
export default function MeasurementSheet({ data, margin = SHEET_MARGIN, layout, measuring, womensStacked = false }: {
  data: MeasurementSheetData; margin?: number; layout?: SheetLayout; measuring?: boolean; womensStacked?: boolean;
}) {
  const sections = sheetSections(data, womensStacked);
  const pages = sections.flatMap((s) => {
    const byId = new Map(s.blocks.map((b) => [b.id, b]));
    const ids = (!measuring && layout?.[s.key]) || [s.blocks.map((b) => b.id)];
    return ids.map((pageIds, i) => ({ section: s, index: i, of: ids.length, blocks: pageIds.map((id) => byId.get(id)).filter((b): b is SheetBlock => !!b) }));
  });
  const page: React.CSSProperties = {
    position: 'relative', width: SHEET_PAGE_WIDTH, padding: margin, boxSizing: 'border-box',
    ...(measuring ? { minHeight: SHEET_PAGE_HEIGHT } : { height: SHEET_PAGE_HEIGHT, overflow: 'hidden' }),
    background: '#fff', color: '#000', fontSize: 15, lineHeight: 1.35,
    fontFamily: "'Tajawal', 'Noto Naskh Arabic', 'Noto Nastaliq Urdu', system-ui, 'Segoe UI', Tahoma, sans-serif",
  };
  return (
    <div dir="rtl" lang="ar">
      <style>{FIGURE_CSS}</style>
      {pages.map((p, n) => (
        <section key={`${p.section.key}-${p.index}`} data-sheet-page={n + 1} data-section={p.section.key} style={page}>
          <div data-section-head={p.section.key} style={{ display: 'flow-root' }}>
            {p.index === 0 ? (
              <>
                <Header data={data} compact={p.section.head === 'compact'} />
                {p.section.title && <SectionTitle label={p.section.title} />}
              </>
            ) : (
              <>
                <Header data={data} compact />
                <SectionTitle label={continued(data, p.section.name, p.index + 1, p.of)} />
              </>
            )}
          </div>
          {p.blocks.map((b) => <div key={b.id} data-block={b.id} style={{ display: 'flow-root' }}>{b.node}</div>)}
          {measuring && p.index === 0 && (
            <div data-sheet-probe="" aria-hidden="true" style={{ position: 'absolute', visibility: 'hidden', top: 0, insetInline: margin, display: 'flow-root' }}>
              <Header data={data} compact />
              <SectionTitle label={continued(data, p.section.name, 2, 2)} />
            </div>
          )}
          {!measuring && margin > 0 && (
            <div dir="ltr" style={{ position: 'absolute', bottom: Math.max(4, margin / 2 - 12), insetInline: 0, textAlign: 'center', fontSize: 15 }}>
              {n + 1} / {pages.length}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
