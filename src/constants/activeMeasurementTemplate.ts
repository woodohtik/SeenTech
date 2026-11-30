import type { TemplateField } from './measurementTemplate';

/**
 * The signed-in shop's measurement template, once loaded, for the plain
 * helpers that show stored measurements (measurementRows: the order's
 * details, the work card, printing, export) -- seen-measurement-templates-task.md.
 * Only set when the shop changed its list; unset, those helpers show today's
 * rows exactly. No dependency here: this module is read on the server too.
 */
const active = new Map<string, readonly TemplateField[]>();

export function setActiveMeasurementTemplate(set: string, template: readonly TemplateField[] | undefined) {
  if (template && template.length) active.set(set, template); else active.delete(set);
}

export function activeMeasurementTemplate(set: string): readonly TemplateField[] | undefined {
  return active.get(set);
}

export function clearActiveMeasurementTemplates() {
  active.clear();
}
