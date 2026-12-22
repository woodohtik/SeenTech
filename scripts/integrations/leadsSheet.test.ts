// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

// seen-leads-sheet-crm-task.md, phase 3: leads-sheet.gs as Google runs it, on a fake spreadsheet.
const SOURCE = fs.readFileSync(path.join(__dirname, 'leads-sheet.gs'), 'utf8');
const ID = 'a9100000-0000-4000-8000-0000000000a1';
const ID2 = 'a9100000-0000-4000-8000-0000000000a2';

const asNumber = (x: string) => (/^\d+$/.test(x) ? String(Number(x)) : x);

function google(secret: string | null = 'k') {
  const sheets = new Map<string, { rows: string[][]; frozen: number; rtl: boolean }>();
  const sheetApi = (name: string) => {
    const s = sheets.get(name)!;
    const api: any = {
      getMaxRows: () => 1000,
      getLastRow: () => s.rows.length,
      getRange: (r: number, c: number, nr: number, nc: number, text = false) => ({
        // As Google does: a value that looks like a number loses its leading zero unless its own range is text («@»).
        setNumberFormat: (f: string) => api.getRange(r, c, nr, nc, text || f === '@'),
        setFontWeight: () => api.getRange(r, c, nr, nc, text),
        setValues: (v: string[][]) => { v.forEach((row, i) => { s.rows[r - 1 + i] = row.slice(0, nc).map((x) => (text ? x : asNumber(x))); }); return api.getRange(r, c, nr, nc, text); },
        createTextFinder: (text: string) => ({
          matchEntireCell: () => ({ findNext: () => {
            for (let i = r - 1; i < r - 1 + nr; i++) if (s.rows[i]?.[c - 1] === text) return { getRow: () => i + 1 };
            return null;
          } }),
        }),
      }),
      // Google's appendRow turns 0550000123 into 550000123, whatever the cells' format (the 23 December test).
      appendRow: (row: string[]) => { s.rows.push(row.map(asNumber)); },
      deleteRow: (n: number) => { s.rows.splice(n - 1, 1); },
      setFrozenRows: (n: number) => { s.frozen = n; },
      setRightToLeft: (v: boolean) => { s.rtl = v; },
    };
    return api;
  };
  const book = {
    getSheetByName: (n: string) => (sheets.has(n) ? sheetApi(n) : null),
    insertSheet: (n: string) => { sheets.set(n, { rows: [], frozen: 0, rtl: false }); return sheetApi(n); },
  };
  const context = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => book },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => (k === 'SEEN_SECRET' ? secret : null) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t: string) => ({ setMimeType: () => JSON.parse(t) }) },
  });
  vm.runInContext(SOURCE, context);
  const post = (body: unknown) => (context as any).doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } });
  return { post, rows: () => sheets.get('طلبات الموقع')?.rows ?? [], sheet: () => sheets.get('طلبات الموقع') };
}

const lead = (id: string, over: Record<string, string> = {}) => ({
  lead_id: id, date: '2026-12-10 13:00', source: 'احجز عرضاً', name: 'محل الفوز', phone: '0551234567',
  city: '', activity: 'خياطة رجالية', interest: '', status: 'جديد', ...over,
});

describe('leads-sheet.gs', () => {
  it('makes the sheet with Q3\'s headings, and adds a request', () => {
    const g = google();
    expect(g.post({ secret: 'k', action: 'upsert', lead: lead(ID) })).toEqual({ ok: true });
    expect(g.rows()[0]).toEqual(['رقم الطلب في سين', 'التاريخ (الرياض)', 'المصدر', 'الاسم', 'الجوال', 'المدينة', 'النشاط', 'الاهتمام', 'الحالة']);
    expect(g.rows()[1]).toEqual([ID, '2026-12-10 13:00', 'احجز عرضاً', 'محل الفوز', '0551234567', '', 'خياطة رجالية', '', 'جديد']);
    expect(g.sheet()).toMatchObject({ frozen: 1, rtl: true });
  });

  it('the same request again updates its row, it does not add one', () => {
    const g = google();
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID) });
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID2) });
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID, { status: 'تم التواصل' }) });
    expect(g.rows()).toHaveLength(3);
    expect(g.rows()[1][8]).toBe('تم التواصل');
  });

  it('delete removes its row; a row it does not have is fine', () => {
    const g = google();
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID) });
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID2) });
    expect(g.post({ secret: 'k', action: 'delete', lead: { lead_id: ID } })).toEqual({ ok: true });
    expect(g.rows().map((r) => r[0])).toEqual(['رقم الطلب في سين', ID2]);
    expect(g.post({ secret: 'k', action: 'delete', lead: { lead_id: ID } })).toEqual({ ok: true });
  });

  it('a wrong or missing secret: refused, nothing written', () => {
    const g = google();
    expect(g.post({ secret: 'nope', action: 'upsert', lead: lead(ID) })).toEqual({ ok: false, error: 'bad secret' });
    expect(g.post({ action: 'upsert', lead: lead(ID) })).toEqual({ ok: false, error: 'bad secret' });
    expect(google(null).post({ secret: '', action: 'upsert', lead: lead(ID) })).toEqual({ ok: false, error: 'bad secret' });
    expect(g.rows()).toEqual([]);
  });

  it('a body that is not JSON, a strange id or action: refused', () => {
    const g = google();
    expect(g.post('{oops')).toEqual({ ok: false, error: 'bad request' });
    expect(g.post({ secret: 'k', action: 'upsert', lead: lead('=1+1') })).toEqual({ ok: false, error: 'bad request' });
    expect(g.post({ secret: 'k', action: 'drop', lead: lead(ID) })).toEqual({ ok: false, error: 'bad request' });
  });

  it('what a visitor types never becomes a formula', () => {
    const g = google();
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID, { name: '=HYPERLINK("http://x","y")', city: '+966', activity: '-1', interest: '@a' }) });
    expect(g.rows()[1].slice(3, 8)).toEqual(['\'=HYPERLINK("http://x","y")', '0551234567', '\'+966', '\'-1', '\'@a']);
  });

  it('the mobile stays as typed, its 0 kept, in a new row and in an update (the 23 December test on staging)', () => {
    const g = google();
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID, { phone: '0550000123' }) });
    expect(g.rows()[1][4]).toBe('0550000123');
    g.post({ secret: 'k', action: 'upsert', lead: lead(ID, { phone: '0550000999' }) });
    expect(g.rows()[1][4]).toBe('0550000999');
    expect(SOURCE, 'no appendRow: it drops the 0').not.toMatch(/\.appendRow\(/);
  });

  it('holds no secret', () => {
    expect(SOURCE).not.toMatch(/SEEN_SECRET'\)\s*\|\||secret\s*=\s*['"][^'"]+['"]/);
  });
});
