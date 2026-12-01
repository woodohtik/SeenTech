import { supabase } from './supabase/client';
import { STYLE_OPTION_COLUMNS, setActiveStyleOptions, type StyleOptionRow } from '../constants/styleOptions';

/**
 * Reading the shop's tailoring options (seen-measurement-templates-task.md,
 * phase 5): shared by useStyleOptions and the vertical config provider.
 */
export const styleOptionsQueryKey = (tenantId: string | null | undefined) => ['style-options', tenantId ?? ''];

export async function loadStyleOptions(tenantId: string): Promise<StyleOptionRow[]> {
  const { data, error } = await supabase.from('tenant_style_options').select(STYLE_OPTION_COLUMNS).eq('tenant_id', tenantId);
  if (error) throw error;
  const rows = (data || []) as StyleOptionRow[];
  setActiveStyleOptions(rows);
  return rows;
}
