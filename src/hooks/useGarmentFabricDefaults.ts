import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase/client';
import type { GarmentFabricDefault } from '../utils/garmentFields';

/** The shop's fabric per garment (seen-open-verticals-task.md, wave 1, women's item 2). */
export function useGarmentFabricDefaults(tenantId: string | null | undefined, enabled = true) {
  const [defaults, setDefaults] = useState<GarmentFabricDefault[]>([]);
  const reload = useCallback(async () => {
    if (!tenantId || !enabled) return;
    const { data, error } = await supabase.from('garment_fabric_defaults').select('garment_type, meters').eq('tenant_id', tenantId);
    if (!error) setDefaults((data || []).map((r: any) => ({ garment_type: r.garment_type, meters: Number(r.meters) })));
  }, [tenantId, enabled]);
  useEffect(() => { void reload(); }, [reload]);
  return { defaults, reload };
}
