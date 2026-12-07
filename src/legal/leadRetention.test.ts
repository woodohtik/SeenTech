import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { PRIVACY, PRIVACY_VERSION } from './legalDocuments';
import { LEAD_RETENTION_MONTHS, LEAD_RETENTION_PARAGRAPH, TRIAL_IDENTITY_PARAGRAPH, WAITLIST_MAX_MONTHS } from './leadRetention';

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
    // Twice on 7 December: the retention line, then the repeat-trial line.
    expect(PRIVACY_VERSION > '2026-12-07-draft').toBe(true);
    expect(PRIVACY.ar.updated).toContain('7 ديسمبر 2026');
    expect(PRIVACY.en.updated).toContain('7 December 2026');
  });
});

// The founder's decision of 7 December 2026: the clean-up deletes from leads
// only, and a demo request's number stays in trial_identities, to stop a
// second free trial. The policy says so, right after the retention line.
describe("what stays after a visitor's request is deleted", () => {
  const SAYS = { ar: 'تكرار التجربة المجانية', en: 'a second free trial', ur: 'مفت آزمائش' } as const;

  test.each(['ar', 'en', 'ur'] as const)('the privacy policy in %s says the number stays on the repeat-trial list', (lang) => {
    const section = PRIVACY[lang].sections.find((s) => s.heading === RETENTION_HEADING[lang])!;
    const at = section.paragraphs.indexOf(TRIAL_IDENTITY_PARAGRAPH[lang]);
    expect(at, 'the paragraph is in the retention section').toBeGreaterThan(0);
    expect(section.paragraphs[at - 1]).toBe(LEAD_RETENTION_PARAGRAPH[lang]);
    expect(TRIAL_IDENTITY_PARAGRAPH[lang]).toContain(SAYS[lang]);
    // No period is promised for the list (it has none), and nothing is left for the lawyer to fill in.
    expect(TRIAL_IDENTITY_PARAGRAPH[lang]).not.toMatch(/\d|\[/);
  });

  test('it is what the database does: phone and email only, and not for a waiting-list sign-up', () => {
    const root = path.resolve(__dirname, '../../supabase');
    const fn = readFileSync(path.join(root, 'schema/functions/trg_register_trial_identity.sql'), 'utf8');
    expect(fn).toContain('INSERT INTO trial_identities(phone, email, first_tenant_id) VALUES (NEW.phone, NEW.email, NEW.tenant_id)');
    expect(fn).not.toMatch(/NEW\.(name|city|interest|business_type|notes)/);
    const waitlist = readFileSync(path.join(root, 'migrations/20270215000000_leads_waitlist.sql'), 'utf8');
    expect(waitlist).toMatch(/CREATE TRIGGER leads_register_trial_identity AFTER INSERT ON public\.leads\s+FOR EACH ROW WHEN \(NEW\.status IS DISTINCT FROM 'waitlist'\)/);
    // The clean-up does not touch the list.
    const sweep = readFileSync(path.join(root, 'schema/functions/leads_retention_sweep.sql'), 'utf8');
    expect(sweep).not.toContain('trial_identities');
  });
});
