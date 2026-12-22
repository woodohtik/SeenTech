import { describe, expect, it, vi } from 'vitest';

// seen-order-inline-customer-task.md, item 4: a shop with no saved settings opens on «رسومي»; a saved choice stays.
let saved: Record<string, unknown> | null = null;
vi.mock('./supabase/client', () => {
  const table = () => {
    const q: any = { select: () => q, eq: () => q };
    q.maybeSingle = async () => ({ data: saved, error: null });
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
    return q;
  };
  return { supabase: { from: () => table() } };
});

const { loadMeasurementTemplate } = await import('./measurementTemplateLoad');

describe('loadMeasurementTemplate: the default view', () => {
  it('no settings saved: «رسومي»', async () => {
    saved = null;
    expect((await loadMeasurementTemplate('t1', 'thobe')).settings.defaultView).toBe('figure');
  });

  it('a shop that picked «بيانات» keeps it', async () => {
    saved = { default_view: 'data', enabled_views: ['data', 'figure', 'data_drawing'], sheet_language: 'en' };
    expect((await loadMeasurementTemplate('t1', 'womens')).settings.defaultView).toBe('data');
  });

  it('a value it does not know: «رسومي»', async () => {
    saved = { default_view: 'old', enabled_views: [], sheet_language: 'en' };
    expect((await loadMeasurementTemplate('t1', 'thobe')).settings).toMatchObject({ defaultView: 'figure', enabledViews: ['data', 'figure', 'data_drawing'] });
  });
});
