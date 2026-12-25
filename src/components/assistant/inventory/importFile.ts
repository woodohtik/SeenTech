/**
 * A spreadsheet attached in Salem's chat (seen-salem-actions-inventory-task.md, phase 4, founder
 * questions 9 and 10). Read in the browser with the inventory screen's own import code; the rows stay in
 * this page's memory. Salem (and so the AI provider) gets a summary and the first 5 rows only.
 */
import {
  PRODUCT_IMPORT_COLUMN_FIELDS,
  mapProductImportHeaders,
  parseProductImportRows,
  type ProductImportField,
  type ProductImportRow,
} from '../../../utils/productImport';

export const IMPORT_ACCEPT = '.xlsx,.xls,.csv';
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const SUMMARY_ROWS = 5;

export interface SheetData { headerRow: string[]; raw: any[][] }
export interface ImportPlan {
  columnOverrides: Record<string, string>;
  defaults: { unit?: string; category?: string; taxType?: string; price?: number };
  skipInvalid: boolean;
}
export interface ImportContext {
  aliases: Partial<Record<ProductImportField, string>>;
  categoryOptions: { value: string; label: string }[];
  existingSkus: Set<string>;
  existingBarcodes: Set<string>;
  reasons: Parameters<typeof parseProductImportRows>[5];
}

/** Why a file is refused before it is read: its type or its size. */
export function importFileProblem(file: { name: string; size: number }): 'type' | 'size' | null {
  if (!/\.(xlsx|xls|csv)$/i.test(file.name)) return 'type';
  if (file.size > MAX_IMPORT_BYTES) return 'size';
  return null;
}

/** A FileReader, as the import screen uses (the test DOM has no File.text()). */
const readFile = (file: File, as: 'text' | 'buffer') => new Promise<string | ArrayBuffer>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string | ArrayBuffer);
  reader.onerror = () => reject(reader.error);
  if (as === 'text') reader.readAsText(file); else reader.readAsArrayBuffer(file);
});

/** The first sheet, as the import screen reads it (header row first). A CSV is read as UTF-8 text. */
export async function readSheet(file: File): Promise<SheetData> {
  const XLSX = await import('xlsx');
  const wb = /\.csv$/i.test(file.name)
    ? XLSX.read(await readFile(file, 'text'), { type: 'string' })
    : XLSX.read(await readFile(file, 'buffer'), { type: 'array' });
  const raw: any[][] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  return { headerRow: raw[0] ? raw[0].map((h: any) => String(h ?? '')) : [], raw };
}

const isFilled = (row: any[] | undefined) => (row || []).some((c) => String(c ?? '').trim() !== '');

/** The import screen's header matching, then Salem's choices: a column to a field, the description, or nothing. */
function columnMap(sheet: SheetData, overrides: Record<string, string>, aliases: ImportContext['aliases']) {
  const colIndex = mapProductImportHeaders(sheet.headerRow, aliases);
  const descriptionCols: number[] = [];
  for (const [header, target] of Object.entries(overrides)) {
    const idx = sheet.headerRow.findIndex((h) => h.trim() === header.trim());
    if (idx < 0) continue;
    for (const f of PRODUCT_IMPORT_COLUMN_FIELDS) if (colIndex[f] === idx) delete colIndex[f];
    if (target === 'description') descriptionCols.push(idx);
    else if ((PRODUCT_IMPORT_COLUMN_FIELDS as readonly string[]).includes(target)) colIndex[target as ProductImportField] = idx;
  }
  return { colIndex, descriptionCols };
}

/** The rows with Salem's column choices and defaults applied, checked by the import screen's parser. */
export function planImportRows(sheet: SheetData, plan: ImportPlan, ctx: ImportContext): ProductImportRow[] {
  const { colIndex, descriptionCols } = columnMap(sheet, plan.columnOverrides, ctx.aliases);
  const raw = sheet.raw.map((r) => [...(r || [])]);
  let width = Math.max(0, ...raw.map((r) => r.length));
  const fill = (field: ProductImportField, value: unknown) => {
    if (value === undefined || value === null || value === '') return;
    let idx = colIndex[field];
    if (idx === undefined) { idx = width++; colIndex[field] = idx; }
    for (let i = 1; i < raw.length; i++) {
      if (isFilled(sheet.raw[i]) && String(raw[i][idx] ?? '').trim() === '') raw[i][idx] = value;
    }
  };
  const d = plan.defaults || {};
  fill('price', d.price);
  if (d.category) fill('category', ctx.categoryOptions.find((o) => o.value === d.category || o.label === d.category)?.label ?? d.category);
  fill('unit', d.unit);
  fill('taxType', d.taxType);
  const parsed = parseProductImportRows(raw, colIndex, ctx.categoryOptions, ctx.existingSkus, ctx.existingBarcodes, ctx.reasons);
  for (const row of parsed) {
    if (!row.resolved) continue;
    const source = sheet.raw[row.rowNumber - 1] || [];
    row.resolved.description = descriptionCols.map((c) => String(source[c] ?? '').trim()).filter(Boolean).join(' - ');
  }
  return parsed;
}

/** What Salem gets: the file's name, its columns and how they map, the counts with reasons, 5 rows. */
export function summarizeImport(fileId: string, fileName: string, sheet: SheetData, ctx: ImportContext): string {
  const { colIndex } = columnMap(sheet, {}, ctx.aliases);
  const fieldOf = (idx: number) => PRODUCT_IMPORT_COLUMN_FIELDS.find((f) => colIndex[f] === idx);
  const parsed = planImportRows(sheet, { columnOverrides: {}, defaults: {}, skipInvalid: false }, ctx);
  const dataRows = sheet.raw.slice(1).filter(isFilled);
  const reasons = new Map<string, number>();
  for (const r of parsed) if (r.status !== 'valid') reasons.set(r.reason || r.status, (reasons.get(r.reason || r.status) || 0) + 1);
  const missingFields = (['name', 'price', 'category'] as const).filter((f) => colIndex[f] === undefined);
  const lines = [
    `[ملف مرفق للاستيراد: ${fileName}، ${dataRows.length} سطر، رقم الملف: ${fileId}]`,
    `الأعمدة: ${sheet.headerRow.map((h, i) => h.trim() && `«${h.trim()}» ← ${fieldOf(i) ?? 'ما له حقل'}`).filter(Boolean).join('، ')}`,
    ...(missingFields.length ? [`أعمدة إلزامية ناقصة: ${missingFields.join('، ')}`] : []),
    `السليمة: ${parsed.filter((r) => r.status === 'valid').length}`,
    ...(reasons.size ? [`ما ينضاف: ${[...reasons].map(([why, n]) => `${why}: ${n}`).join('، ')}`] : []),
    `أول ${Math.min(SUMMARY_ROWS, dataRows.length)} أسطر:`,
    ...dataRows.slice(0, SUMMARY_ROWS).map((r, i) => `${i + 1}. ${r.map((c) => String(c ?? '').trim()).join(' | ')}`),
  ];
  return lines.join('\n');
}

/** The attached files of this page, by attachment id (gone when the page closes: «ارفق الملف مرة ثانية»). */
const files = new Map<string, { name: string; sheet: SheetData }>();
export const rememberImportFile = (id: string, name: string, sheet: SheetData) => { files.set(id, { name, sheet }); };
export const importFileFor = (id: string | undefined) => (id ? files.get(id) : undefined);
