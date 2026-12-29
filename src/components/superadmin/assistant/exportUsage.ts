import type { TFunction } from 'i18next';
import { exportRows, type UsageRow, type UsageKind } from './analyticsMath';

/* seen-assistant-admin-task.md, phase 2 item 9: the period's lines as an .xlsx file -- day, shop, kind, model,
   tokens, cost -- with the same filter as the page. A text that a spreadsheet would run as a formula is written
   as text (exportRows). xlsx is loaded only when the button is pressed. */
const COLUMNS = ['day', 'shop', 'kind', 'channel', 'provider', 'model', 'calls', 'failed', 'input', 'cached', 'audio', 'output', 'audio_seconds', 'cost_usd', 'cost_sar'] as const;

export async function exportUsageXlsx(rows: UsageRow[], t: TFunction, rate: number, from: string, to: string) {
  const k = (key: string) => t(`saas.assistant_centre.excel.${key}`);
  const lines = exportRows(rows, { platform: k('platform'), kind: (kind: UsageKind) => k(`kinds.${kind}`), rate })
    .map((r) => Object.fromEntries(COLUMNS.map((c) => [k(`columns.${c}`), r[c]])));
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(lines, { header: COLUMNS.map((c) => k(`columns.${c}`)) }), k('sheet').slice(0, 31));
  XLSX.writeFile(book, `${k('file')}_${from}_${to}.xlsx`);
}
