// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-trust-compliance-task.md, phase 1 item 5 (finding م5): a bank account that is
// not Seen's own is never shown to a shop that is about to transfer money.
const row = vi.hoisted(() => ({ value: null as null | Record<string, unknown> }));
vi.mock('../../lib/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row.value ? { value: row.value } : null }) }) }) }) },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: string) => (typeof d === 'string' ? d : k) }) }));

import BankTransferBox from './BankTransferBox';
import { getBankTransferSettings } from '../../services/bankTransferService';

afterEach(() => { cleanup(); row.value = null; });

const REAL = { bankName: 'بنك الاختبار', accountHolder: 'شركة سين تكنولوجي', iban: 'SA0000000000000000000000' };

describe('the bank details a shop transfers to', () => {
  it('nothing saved by the platform admin: there are no details, not made-up ones', async () => {
    expect(await getBankTransferSettings()).toBeNull();
    row.value = { bankName: 'بنك', accountHolder: '', iban: 'SA00' };
    expect(await getBankTransferSettings(), 'a half-filled setting is not shown either').toBeNull();
    row.value = REAL;
    expect(await getBankTransferSettings()).toEqual(REAL);
  });

  it('no example account is left in the code', () => {
    const source = readFileSync(path.resolve(__dirname, '../../services/bankTransferService.ts'), 'utf8');
    expect(source).not.toMatch(/SA\d{10,}|مصرف الراجحي|DEFAULT_BANK_TRANSFER_SETTINGS/);
    for (const file of ['../BillingSettings.tsx', '../SaaSSystemSettings.tsx']) {
      expect(readFileSync(path.resolve(__dirname, file), 'utf8'), file).not.toContain('DEFAULT_BANK_TRANSFER_SETTINGS');
    }
  });

  it('without details the box says so and sends the shop to support', () => {
    render(<BankTransferBox bank={null} />);
    expect(screen.getByRole('alert').textContent).toContain('بيانات التحويل غير متاحة الآن، تواصل مع الدعم');
    expect(document.body.textContent).not.toMatch(/SA\d{4}/);
    // No IBAN to copy: the one button is the support number, which opens WhatsApp.
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['+966539997274']);
  });

  it('with details it shows them, with a button to copy the IBAN', () => {
    render(<BankTransferBox bank={REAL} />);
    expect(document.body.textContent).toContain(REAL.bankName);
    expect(document.body.textContent).toContain(REAL.accountHolder);
    expect(document.body.textContent).toContain(REAL.iban);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
