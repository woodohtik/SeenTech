/**
 * Salem's draft and file as words in his bubble (seen-salem-chat-buttons-task.md, phase 2): the same lines as
 * his data (toolText's sections), no table and no button. The draft: its name in bold, then one line per field
 * the employee cares about -- the price with its tax, the unit, the quantity, the supplier, and whatever else
 * was said. What the add screen fills by itself is not shown (SKU and barcode «تلقائي», an alert at 0).
 * The price's words are the add screen's own (ProductFormFields: per metre for a fabric).
 */
import type { TFunction } from 'i18next';
import type { InventoryDraft } from '../../../shared/inventoryDraft';
import type { ProductImportRow } from '../../../utils/productImport';
import type { Line, Seg, ToolSection } from '../chat/toolText';

const said = (label: string, ...value: Seg[]): Line => ({ text: [`${label}: `, ...value] });

export function draftSections(draft: InventoryDraft, t: TFunction): ToolSection[] {
  const unit = (u: string) => t(`inventory.units.${u}`, { defaultValue: t(`units.${u}`, u) });
  const lines: Line[] = [{ strong: [draft.name] }];
  if (draft.pricePerUnit) {
    const priceLabel = t(draft.kind === 'fabric' ? 'inventory.selling_price_per_meter' : 'inventory.selling_price_label');
    lines.push(said(priceLabel, { money: draft.pricePerUnit }, `${t('ai.inventory.sep')}${t(`ai.inventory.tax_note_${draft.taxType}`)}`));
  }
  lines.push(said(t('ai.inventory.unit'), unit(draft.unit)));
  if (draft.rollContent) lines.push(said(t('ai.inventory.roll_content'), `${draft.rollContent} ${draft.contentUnit ? unit(draft.contentUnit) : ''}`.trim()));
  if (draft.fabricWidthCm) lines.push(said(t('ai.inventory.width'), `${draft.fabricWidthCm} cm`));
  if (draft.openingQuantity) lines.push(said(t('ai.inventory.quantity'), `${draft.openingQuantity} ${unit(draft.unit)}`));
  if (draft.costPrice) lines.push(said(t('ai.inventory.cost'), { money: draft.costPrice }));
  if (draft.wholesalePrice) lines.push(said(t('ai.inventory.wholesale'), { money: draft.wholesalePrice }));
  if (draft.supplierName) lines.push(said(t('ai.inventory.supplier'), draft.supplierName));
  if (draft.minThreshold) lines.push(said(t('ai.inventory.min'), String(draft.minThreshold)));
  if (draft.sku) lines.push(said(t('ai.inventory.sku'), draft.sku));
  if (draft.barcode) lines.push(said(t('ai.inventory.barcode'), draft.barcode));
  if (draft.description) lines.push(said(t('ai.inventory.description'), draft.description));
  return [{ name: 'draftInventoryItem', blocks: [lines] }];
}

/**
 * The file: how many will be added, the first 5 (each with its price) and «و22 غيرها» with «اعرض الباقي»,
 * then the rows that will not be added and why. `rows` is null while the file is read.
 */
export function importSections(fileName: string | undefined, rows: ProductImportRow[] | null, t: TFunction): ToolSection[] {
  const title = fileName ? `${t('ai.inventory.import_title')}: ${fileName}` : t('ai.inventory.import_title');
  if (!rows) return [{ name: 'draftInventoryImport', title, blocks: [] }];
  const valid = rows.filter((r) => r.status === 'valid');
  const skipped = rows.filter((r) => r.status !== 'valid');
  const sections: ToolSection[] = [{
    name: 'draftInventoryImport',
    title,
    blocks: [],
    empty: valid.length ? t('ai.inventory.import_count', { count: valid.length }) : t('ai.inventory.import_none'),
  }];
  if (valid.length) {
    sections.push({ name: 'draftInventoryImport', blocks: valid.map((r) => [{ strong: [r.resolved!.name], text: [t('ai.inventory.sep'), { money: r.resolved!.price }] }]) });
  }
  if (skipped.length) {
    sections.push({
      name: 'draftInventoryImport',
      title: t('ai.inventory.import_skipped'),
      blocks: skipped.map((r) => [{ text: [`${t('ai.inventory.import_row')} ${r.rowNumber}${r.name ? ` (${r.name})` : ''}: ${r.reason}`] }]),
    });
  }
  return sections;
}
