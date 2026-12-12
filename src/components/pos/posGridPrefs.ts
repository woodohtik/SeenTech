import { useCallback, useState } from 'react';
import { POS_SORTS, type PosSort } from './posProductSort';
import type { PosTileSize } from './PosProductTile';

/**
 * How the POS shows its products, kept per employee on the device
 * (seen-pos-product-grid-task.md, phase 2): grid or list, «الترتيب», and the
 * tile size (Q3). A missing or broken value falls back field by field.
 */
export interface PosGridPrefs {
  view: 'grid' | 'list';
  sort: PosSort;
  size: PosTileSize;
}

export const DEFAULT_POS_GRID_PREFS: PosGridPrefs = { view: 'grid', sort: 'top', size: 'normal' };

const key = (tenantId: string | null | undefined, staffId: string | null | undefined) => `pos_grid_prefs:${tenantId || '-'}:${staffId || '-'}`;

export function readPosGridPrefs(tenantId: string | null | undefined, staffId: string | null | undefined): PosGridPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(key(tenantId, staffId)) || '{}') as Partial<Record<keyof PosGridPrefs, unknown>>;
    return {
      view: raw.view === 'list' ? 'list' : 'grid',
      sort: POS_SORTS.includes(raw.sort as PosSort) ? (raw.sort as PosSort) : DEFAULT_POS_GRID_PREFS.sort,
      size: raw.size === 'small' ? 'small' : 'normal',
    };
  } catch {
    return { ...DEFAULT_POS_GRID_PREFS };
  }
}

export function usePosGridPrefs(tenantId: string | null | undefined, staffId: string | null | undefined): [PosGridPrefs, (change: Partial<PosGridPrefs>) => void] {
  const [prefs, setPrefs] = useState(() => readPosGridPrefs(tenantId, staffId));
  const [owner, setOwner] = useState(key(tenantId, staffId));
  // Another employee on the same device: their own choice.
  if (owner !== key(tenantId, staffId)) {
    setOwner(key(tenantId, staffId));
    setPrefs(readPosGridPrefs(tenantId, staffId));
  }
  const update = useCallback((change: Partial<PosGridPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...change };
      try { localStorage.setItem(key(tenantId, staffId), JSON.stringify(next)); } catch { /* private mode: for this visit only */ }
      return next;
    });
  }, [tenantId, staffId]);
  return [prefs, update];
}
