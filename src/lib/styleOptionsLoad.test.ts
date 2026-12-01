import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-splash-pickers-style-groups-google-signup-task.md, phase 4: the options
// and the hidden groups, read together (two requests at once) under one key.
const calls: string[] = [];
const tables: Record<string, { data: unknown[] | null; error: unknown }> = {};
vi.mock('./supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: async () => { calls.push(table); return tables[table]; },
      }),
    }),
  },
}));

import { loadStyleOptions } from './styleOptionsLoad';
import { activeStyleOptions } from '../constants/styleOptions';

beforeEach(() => {
  calls.length = 0;
  tables.tenant_style_options = { data: [], error: null };
  tables.tenant_style_groups = { data: [{ group_key: 'collarType', hidden: true }], error: null };
});

describe('loadStyleOptions', () => {
  it('reads the options and the groups, and the hidden group reaches the displays', async () => {
    const setup = await loadStyleOptions('tn');
    expect(calls.sort()).toEqual(['tenant_style_groups', 'tenant_style_options']);
    expect(setup).toEqual({ rows: [], groupRows: [{ group_key: 'collarType', hidden: true }] });
    expect(activeStyleOptions().find((g) => g.key === 'collarType')?.hidden).toBe(true);
  });

  it('a failed read is an error, not a shop with nothing hidden', async () => {
    tables.tenant_style_groups = { data: null, error: { message: 'x' } };
    await expect(loadStyleOptions('tn')).rejects.toBeTruthy();
  });
});
