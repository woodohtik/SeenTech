import type { FieldSchema } from '../types/expansion';

/**
 * The order line's fields for its garment (seen-open-verticals-task.md, wave 1,
 * women's tailoring item 2): vertical_field_schemas.show_for_garments names
 * the garments a field belongs to (an abaya's «نوع العباية»); NULL = every
 * garment. Until a garment is chosen, the common fields only.
 */
export function fieldsForGarment<F extends Pick<FieldSchema, 'field_key'> & { show_for_garments?: string[] | null }>(
  fields: readonly F[], garmentType: string | null | undefined,
): F[] {
  return fields.filter((f) => !f.show_for_garments || f.show_for_garments.length === 0 || (!!garmentType && f.show_for_garments.includes(garmentType)));
}

export interface GarmentFabricDefault { garment_type: string; meters: number }

/**
 * The shop's fabric for one piece of a garment (garment_fabric_defaults):
 * «عباية» = 3.5 m. None for a garment without a figure, or none chosen --
 * the metres are then typed by hand, as before.
 */
export function defaultPerPieceMeters(defaults: readonly GarmentFabricDefault[], garmentType: string | null | undefined): number | null {
  if (!garmentType) return null;
  const hit = defaults.find((d) => d.garment_type === garmentType);
  return hit && Number(hit.meters) > 0 ? Number(hit.meters) : null;
}
