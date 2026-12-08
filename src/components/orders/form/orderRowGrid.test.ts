import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-home-order-login-polish-task.md, phase 2: the quantity's field was 34px on a phone and 40px on a
// computer between its two buttons, and the price's too narrow for «12,500.00». The row's grid (index.css,
// `.order-row`) holds a column for each that cannot shrink; this reads the three layouts and does the sums.
// The real widths, on the eight windows, are measured in e2e/golden/zz-polish.spec.ts.
const css = readFileSync('src/index.css', 'utf8');
const REM = 16;
const STEPPER = 44; // w-11
const STEPPER_GAP = 4; // gap-1, twice
const SYMBOL = 14; // the riyal's mark itself (h-3.5); the field's width without it is what the task measures
const QTY_FIELD = 64;
const PRICE_FIELD = 112;

/** `.order-row { ... }` as it stands outside any container query, then inside each one. */
function layout(minWidth: number | null) {
  const from = minWidth === null ? css.indexOf('\n.order-row {') : css.indexOf(`@container (min-width: ${minWidth}px) {\n  .order-row {`);
  expect(from, `the layout from ${minWidth ?? 0}px`).toBeGreaterThan(-1);
  const body = css.slice(from, css.indexOf('}', from));
  const columns = body.match(/grid-template-columns:\s*([^;]+);/)![1].match(/minmax\([^)]*\)|[^\s]+/g)!;
  const areas = [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1].trim().split(/\s+/));
  const gap = parseFloat(body.match(/gap:\s*([\d.]+)rem/)?.[1] ?? '0') * REM;
  return { columns, areas, gap };
}
/** The least a column can be, in px. */
const least = (column: string) => {
  const m = column.match(/^minmax\(([\d.]+)rem,/);
  if (m) return parseFloat(m[1]) * REM;
  if (/^[\d.]+rem$/.test(column)) return parseFloat(column) * REM;
  return 0; // auto, or minmax(0, …)
};
/** The least width of an area: its columns and the gaps between them. */
function leastWidth(l: ReturnType<typeof layout>, name: string, gap: number) {
  const row = l.areas.find((r) => r.includes(name))!;
  const cols = row.map((a, i) => (a === name ? i : -1)).filter((i) => i >= 0);
  return cols.reduce((sum, i) => sum + least(l.columns[i]), 0) + gap * (cols.length - 1);
}

describe('the piece row\'s grid keeps room for the quantity and the price', () => {
  const phone = layout(null);
  const twoLines = layout(520);
  const oneLine = layout(860);
  const cases = [
    ['a phone (under 520px)', phone, phone.gap],
    ['two lines (from 520px)', twoLines, twoLines.gap],
    ['one line (from 860px)', { ...oneLine, areas: oneLine.areas }, twoLines.gap], // the gap is inherited from 520px
  ] as const;

  it.each(cases)('%s: the quantity field is 64px at least between two 44px buttons', (_name, l, gap) => {
    expect(leastWidth(l, 'qty', gap) - 2 * STEPPER - 2 * STEPPER_GAP).toBeGreaterThanOrEqual(QTY_FIELD);
  });

  it.each(cases.slice(1))('%s: the price field is 112px at least beside the riyal\'s mark', (_name, l, gap) => {
    expect(leastWidth(l, 'price', gap) - SYMBOL).toBeGreaterThanOrEqual(PRICE_FIELD);
  });

  it('a phone: the quantity starts under the number, the price runs to the row\'s end, and the total has a column of its own width', () => {
    expect(phone.areas).toEqual([
      ['n', 'type', 'type', 'type', 'del'],
      ['n', 'fab', 'fab', 'fab', 'fab'],
      ['qty', 'qty', 'price', 'price', 'price'],
      ['meas', 'meas', 'meas', 'tot', 'tot'],
    ]);
    expect(phone.columns).toEqual(['1.5rem', '8.25rem', 'minmax(0, 1fr)', 'auto', '2.75rem']);
    // The price is what the quantity leaves. A 360px phone leaves the list 310px, and the row 6px of padding a side.
    const row = 310 - 12;
    expect(row - leastWidth(phone, 'qty', phone.gap) - phone.gap - SYMBOL).toBeGreaterThanOrEqual(PRICE_FIELD);
    expect(readFileSync('src/components/orders/form/OrderPieceRow.tsx', 'utf8')).toContain('order-row rounded-2xl bg-surface-muted p-1.5 @min-[520px]:p-2');
  });

  it('one line only where its columns fit: their least widths, the gaps and the row\'s padding are within 860px', () => {
    const sum = oneLine.columns.reduce((s, c) => s + least(c), 0) + twoLines.gap * (oneLine.columns.length - 1) + 16;
    // «المجموع» is `minmax(4.5rem, auto)`: counted at its least.
    expect(sum).toBeLessThanOrEqual(860);
    expect(oneLine.areas).toEqual([['n', 'type', 'fab', 'qty', 'price', 'meas', 'tot', 'del']]);
  });

  it('two lines only where they fit: 520px', () => {
    const line = twoLines.areas[1];
    const sum = line.reduce((s, _a, i) => s + least(twoLines.columns[i]), 0) + twoLines.gap * (line.length - 1) + 16;
    expect(sum).toBeLessThanOrEqual(520);
  });
});
