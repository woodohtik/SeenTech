import { supabase } from './supabase/client';
import {
  STYLE_GROUP_COLUMNS, STYLE_OPTION_COLUMNS, setActiveStyleOptions, type StyleGroupRow, type StyleOptionRow,
} from '../constants/styleOptions';

/**
 * Reading the shop's tailoring options (seen-measurement-templates-task.md,
 * phase 5): shared by useStyleOptions and the vertical config provider --
 * with the groups it hid (seen-splash-pickers-style-groups-google-signup-task.md,
 * phase 4), both at once under the one key.
 */
export const styleOptionsQueryKey = (tenantId: string | null | undefined) => ['style-options', tenantId ?? ''];

export interface StyleSetup { rows: StyleOptionRow[]; groupRows: StyleGroupRow[] }

export async function loadStyleOptions(tenantId: string): Promise<StyleSetup> {
  const [options, groups] = await Promise.all([
    supabase.from('tenant_style_options').select(STYLE_OPTION_COLUMNS).eq('tenant_id', tenantId),
    supabase.from('tenant_style_groups').select(STYLE_GROUP_COLUMNS).eq('tenant_id', tenantId),
  ]);
  if (options.error) throw options.error;
  if (groups.error) throw groups.error;
  const setup = { rows: (options.data || []) as StyleOptionRow[], groupRows: (groups.data || []) as StyleGroupRow[] };
  setActiveStyleOptions(setup.rows, setup.groupRows);
  return setup;
}
