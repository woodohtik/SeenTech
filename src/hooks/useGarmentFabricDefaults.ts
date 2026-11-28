import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase/client';
import type { GarmentFabricDefault } from '../utils/garmentFields';

/**
 * The shop's fabric per garment (seen-open-verticals-task.md, wave 1, women's
 * item 2), and the vertical's reference figures it falls back on (wave 2:
 * a sofa 18 yards, a chair 4 -- vertical_piece_defaults).
 */
export function useGarmentFabricDefaults(tenantId: string | null | undefined, enabled = true, vertical?: string | null) {
  const [defaults, setDefaults] = useState<GarmentFabricDefault[]>([]);
  const [reference, setReference] = useState<GarmentFabricDefault[]>([]);
  const reload = useCallback(async () => {
    if (!tenantId || !enabled) return;
    const { data, error } = await supabase.from('garment_fabric_defaults').select('garment_type, meters').eq('tenant_id', tenantId);
    if (!error) setDefaults((data || []).map((r: any) => ({ garment_type: r.garment_type, meters: Number(r.meters) })));
  }, [tenantId, enabled]);
  useEffect(() => { void reload(); }, [reload]);
  useEffect(() => {
    if (!enabled || !vertical) return;
    let live = true;
    supabase.from('vertical_piece_defaults').select('piece_type, meters').eq('vertical_key', vertical).then(({ data, error }) => {
      if (live && !error) setReference((data || []).map((r: any) => ({ garment_type: r.piece_type, meters: Number(r.meters) })));
    });
    return () => { live = false; };
  }, [vertical, enabled]);
  return { defaults, reference, reload };
}
