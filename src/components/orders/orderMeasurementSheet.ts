import { STYLE_GROUPS, isUnsetStyleValue } from '../../constants/styleOptions';
import type { Order } from '../../types';
import type { SheetPieceInput } from '../printing/measurementSheetExport';
import { additionsImages } from './additionsImages';

/**
 * An order's pieces for its measurement sheet (seen-order-sheet-untaxed-invoice-task.md,
 * question 5 and phase 3), the same from the order's details and from the
 * orders list: a piece per tailored line -- its own measurements (or the
 * order's when it kept none), its tailoring options, its name, its extras
 * and embroidery. No tailored line: the order's measurements as one piece.
 * Nothing to measure: no piece (the list's button is dimmed). A piece's photos of
 * its «إضافات أخرى» go with it (seen-order-inline-customer-task.md, item 15).
 *
 * `orderValues`: the measurements the order shows (Orders.tsx, orderMeasurements).
 */
type Line = Order['items'][number] & { measurements?: unknown };

const hasKeys = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && Object.keys(v).length > 0;

function lineOptions(line: Line): Record<string, string> {
  const source = line as unknown as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const g of STYLE_GROUPS) {
    const value = source[g.key] ?? line.attributes?.[g.key];
    if (typeof value === 'string' && value.trim() && !isUnsetStyleValue(g.key, value)) out[g.key] = value;
  }
  return out;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function orderSheetPieces(order: Order, orderValues: object | null | undefined): SheetPieceInput[] {
  const fallback = hasKeys(orderValues) ? orderValues : null;
  const pieces: SheetPieceInput[] = [];
  for (const line of (order.items || []) as Line[]) {
    const own = hasKeys(line.measurements) ? line.measurements : null;
    const options = lineOptions(line);
    if (!own && Object.keys(options).length === 0) continue;
    const photos = additionsImages(line);
    pieces.push({
      values: { ...(own ?? fallback ?? {}), ...options },
      name: text(line.garmentType) || text(line.name),
      extras: [text(line.additions), text(line.embroidery)].filter(Boolean),
      ...(photos.length ? { photos } : {}),
    });
  }
  if (pieces.length === 0 && fallback) pieces.push({ values: fallback, name: '', extras: [] });
  return pieces;
}
