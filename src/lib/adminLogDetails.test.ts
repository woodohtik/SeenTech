import { describe, expect, it } from 'vitest';
import { logDetailsText } from './adminLogDetails';

// seen-superadmin-audit-2026-12-10-task.md, phase 5 item 3: «السجل فيه الاثنين بالعربي». The server writes
// these lines in English with the shop's id first; the page reads them in Arabic, by the shop's name.
const t = (key: string, vars?: Record<string, unknown>) => `${key}${vars ? ' ' + JSON.stringify(vars) : ''}`;

describe('the security log details, read in Arabic', () => {
  it('a plan activated', () => {
    const d = 'tenant 4632ad6d-f71e-43cb-a47c-13f3233d0c02 (اختبار نشاط — محلات الأقمشة): plan  -> basic, amount 999.00, until 2027-12-11 14:14:12.34238+00, reason: تجربة (محل اختبار)';
    expect(logDetailsText('activate_plan', d, t)).toBe(
      'saas.console.log_details.activate_plan {"shop":"اختبار نشاط — محلات الأقمشة","plan":"basic","amount":"999.00","until":"2027-12-11","reason":"تجربة (محل اختبار)"}',
    );
  });

  it('a trial extended, with or without its old end', () => {
    const d = 'tenant c3abf479-557a-4987-beb3-9c9b15f2d903 (اختبار نشاط — أثاث وتنجيد): +14 days, trial ends 2026-12-25 14:13:55.147341+00 (was ), reason: تجربة';
    expect(logDetailsText('extend_trial', d, t)).toBe(
      'saas.console.log_details.extend_trial {"shop":"اختبار نشاط — أثاث وتنجيد","days":"14","until":"2026-12-25","reason":"تجربة"}',
    );
    const was = 'tenant c3 (محل): +7 days, trial ends 2026-12-25 10:00:00+00 (was 2026-12-18 10:00:00+00), reason: طلب';
    expect(logDetailsText('extend_trial', was, t)).toContain('"days":"7"');
  });

  it('a vertical changed', () => {
    expect(logDetailsText('change_tenant_vertical', 'tenant ab (محل): tailoring -> fabric_store', t)).toBe(
      'saas.console.log_details.change_tenant_vertical {"shop":"محل","from":"tailoring","to":"fabric_store"}',
    );
  });

  it('anything else, or a line of another shape, is shown as written', () => {
    expect(logDetailsText('activate_plan', 'Merchant x re-activated', t)).toBe('Merchant x re-activated');
    expect(logDetailsText('restore_tenant', 'tenant a (b): c -> d', t)).toBe('tenant a (b): c -> d');
    expect(logDetailsText('extend_trial', '', t)).toBe('');
  });
});
