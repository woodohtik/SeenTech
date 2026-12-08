import { supabase } from '../lib/supabase/client';

/**
 * تفاصيل التحويل البنكي المعروضة للتجّار عند الاشتراك بالتحويل البنكي
 * (BillingSettings.tsx) -- كانت الثلاثة (اسم البنك، اسم المستفيد، رقم
 * الآيبان) مثبَّتة بالكود/ملفات الترجمة بلا أي شاشة إدارية لتعديلها.
 * saas_settings['bank_transfer'] الآن المصدر الحي الوحيد، بنفس نمط
 * 'branding'/'platform'/'referral_program' في SaaSSystemSettings.tsx.
 */
export interface BankTransferSettings {
  bankName: string;
  accountHolder: string;
  iban: string;
}

/** An empty form, for the platform admin's screen before anything is saved. */
export const EMPTY_BANK_TRANSFER_SETTINGS: BankTransferSettings = { bankName: '', accountHolder: '', iban: '' };

/**
 * The details the platform admin saved, or null when they are not all there.
 * There is no account in the code to fall back on: a shop about to transfer
 * money is never shown an account that is not Seen's own
 * (seen-trust-compliance-task.md, phase 1 item 5).
 */
export async function getBankTransferSettings(): Promise<BankTransferSettings | null> {
  const { data } = await supabase.from('saas_settings').select('value').eq('key', 'bank_transfer').maybeSingle();
  const bankName = String(data?.value?.bankName ?? '').trim();
  const accountHolder = String(data?.value?.accountHolder ?? '').trim();
  const iban = String(data?.value?.iban ?? '').trim();
  return bankName && accountHolder && iban ? { bankName, accountHolder, iban } : null;
}
