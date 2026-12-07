import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { PRIVACY, PRIVACY_VERSION } from './legalDocuments';
import { LEAD_RETENTION_MONTHS, WAITLIST_MAX_MONTHS } from './leadRetention';

// seen-trust-compliance-task.md, phase 5 item 7: what the privacy policy says
// about a visitor's request is what the database does
// (supabase/migrations/20270216000000_leads_retention.sql).
const RETENTION_HEADING = { ar: 'مدة الاحتفاظ', en: 'How long we keep it', ur: 'ہم اسے کب تک رکھتے ہیں' } as const;

describe("how long a visitor's request is kept", () => {
  test('the numbers are the founder\'s: 12 months, and 24 at most on a waiting list', () => {
    expect(LEAD_RETENTION_MONTHS).toBe(12);
    expect(WAITLIST_MAX_MONTHS).toBe(24);
  });

  test("the database's setting starts at the same numbers", () => {
    const sql = readFileSync(path.resolve(__dirname, '../../supabase/migrations/20270216000000_leads_retention.sql'), 'utf8');
    const setting = /\('leads_retention', '(\{[^']+\})'::jsonb\)/.exec(sql);
    expect(setting, 'the setting the migration writes').not.toBeNull();
    expect(JSON.parse(setting![1])).toEqual({ months: LEAD_RETENTION_MONTHS, waitlist_max_months: WAITLIST_MAX_MONTHS, waitlist_opened: {} });
    // And the function falls back to them when the setting is missing.
    expect(sql).toContain(`COALESCE((v_cfg->>'months')::integer, ${LEAD_RETENTION_MONTHS})`);
    expect(sql).toContain(`COALESCE((v_cfg->>'waitlist_max_months')::integer, ${WAITLIST_MAX_MONTHS})`);
  });

  test.each(['ar', 'en', 'ur'] as const)('the privacy policy in %s says both, in its retention section', (lang) => {
    const section = PRIVACY[lang].sections.find((s) => s.heading === RETENTION_HEADING[lang]);
    expect(section, 'the retention section').toBeDefined();
    const line = section!.paragraphs.filter((p) => p.includes(String(LEAD_RETENTION_MONTHS)) && p.includes(String(WAITLIST_MAX_MONTHS)));
    expect(line, 'one paragraph with both numbers').toHaveLength(1);
    // It does not promise more than the clean-up does: the request is deleted, said once.
    expect(line[0]).not.toMatch(/\[/);
  });

  test('the policy changed, so its version and date did; the terms did not', () => {
    expect(PRIVACY_VERSION >= '2026-12-07').toBe(true);
    expect(PRIVACY.ar.updated).toContain('7 ديسمبر 2026');
    expect(PRIVACY.en.updated).toContain('7 December 2026');
  });
});
