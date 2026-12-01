/**
 * referralService — برنامج الإحالة (Referral)
 * --------------------------------------------
 * رابط إحالة لكل عميل · 300 ر.س تُمنَح عند اشتراك المُحال (لا مجرد تسجيله) وخلال 30 يوماً من تسجيله.
 * سحب عند تجاوز 1000 (مراجعة يدوية في داشبورد سين).
 * SQL: supabase/migrations/20260910050000_backfill_referral_program.sql
 * (الأصل المؤرشَف في supabase/legacy-setup/REFERRAL_program.sql).
 */

import { supabase } from '../lib/supabase/client';
import { PUBLIC_SITE_URL } from '../constants/site';

/**
 * seen-fields-categories-referral-task.md #5 -- هذان كانا ثابتين فعلياً في
 * كل من هذا الملف وداخل RPCs قاعدة البيانات بشكل مستقل ومكرَّر (بلا أي
 * شاشة إدارية لتعديلهما). الآن يُقرآن ديناميكياً من saas_settings (مفتاح
 * 'referral_program') عبر getReferralProgramSettings أدناه؛ هذان الثابتان
 * يبقيان فقط كقيمة افتراضية تُعرَض قبل اكتمال التحميل الأول.
 */
export const REWARD_PER_REFERRAL = 300;
export const MIN_WITHDRAWAL = 1000;   // السحب متاح من هذا المبلغ فأكثر (1000 أو أكثر)
/** The public site (constants/site.ts): referral links point here. */
export const SITE = PUBLIC_SITE_URL;

export interface Wallet { balance: number; total_earned: number; }
export interface ReferralRow { id: string; referred_tenant_id: string; reward_amount: number; status: string; created_at: string; qualified_until?: string; credited_at?: string; }
export interface Withdrawal { id: string; tenant_id?: string; amount: number; iban?: string; beneficiary?: string; status: string; admin_note?: string; requested_at: string; processed_at?: string; }
export interface ReferralProgramSettings { enabled: boolean; rewardPerReferral: number; minWithdrawal: number; }

/** إعدادات برنامج الإحالة العامة (شاشة سوبر أدمن) -- saas_settings['referral_program']. */
export async function getReferralProgramSettings(): Promise<ReferralProgramSettings> {
  const { data } = await supabase.from('saas_settings').select('value').eq('key', 'referral_program').maybeSingle();
  return {
    enabled: data?.value?.enabled !== false,
    rewardPerReferral: Number(data?.value?.rewardPerReferral) || REWARD_PER_REFERRAL,
    minWithdrawal: Number(data?.value?.minWithdrawal) || MIN_WITHDRAWAL,
  };
}

/** يضمن وجود كود إحالة للمحل ويُرجعه. */
export async function ensureReferralCode(tenantId: string): Promise<string> {
  const { data, error } = await supabase.rpc('ensure_referral_code', { p_tenant: tenantId });
  if (error) throw error;
  return data as string;
}

export function referralLink(code: string): string {
  return `${SITE}/?ref=${code}`;
}

export async function getWallet(tenantId: string): Promise<Wallet> {
  const { data } = await supabase.from('referral_wallets').select('balance,total_earned').eq('tenant_id', tenantId).maybeSingle();
  return { balance: Number(data?.balance || 0), total_earned: Number(data?.total_earned || 0) };
}

export async function listReferrals(tenantId: string): Promise<ReferralRow[]> {
  const { data } = await supabase.from('referrals').select('*').eq('referrer_tenant_id', tenantId).order('created_at', { ascending: false });
  return (data || []) as ReferralRow[];
}

/** يُستدعى من تدفّق التسجيل عند وجود ?ref=CODE (يسجّل إحالة «معلّقة» — تُحتسب عند اشتراك المُحال). */
/** True once answered (recorded, or nothing to record); false on an error -- lib/referralSignup.ts keeps the code and tries again. */
/** The trade name of each shop this shop referred (question 4): the name only, its own referrals only. */
export async function listReferralShopNames(): Promise<Record<string, string>> {
  const { data } = await supabase.rpc('my_referral_shop_names');
  return Object.fromEntries(((data || []) as { referred_tenant_id: string; shop_name: string }[]).map((r) => [r.referred_tenant_id, r.shop_name]));
}

export async function recordReferralOnSignup(refCode: string, referredTenantId: string): Promise<boolean> {
  if (!refCode) return true;
  const { error } = await supabase.rpc('record_referral', { p_ref_code: refCode, p_referred_tenant: referredTenantId });
  return !error;
}

/** طلب سحب (الحد الأدنى من إعدادات البرنامج، minWithdrawal). */
export async function requestWithdrawal(tenantId: string, amount: number, iban: string, beneficiary: string): Promise<string> {
  const { data, error } = await supabase.rpc('request_withdrawal', { p_tenant: tenantId, p_amount: amount, p_iban: iban, p_beneficiary: beneficiary });
  if (error) throw error;
  return data as string;
}

export async function listMyWithdrawals(tenantId: string): Promise<Withdrawal[]> {
  const { data } = await supabase.from('withdrawal_requests').select('*').eq('tenant_id', tenantId).order('requested_at', { ascending: false });
  return (data || []) as Withdrawal[];
}

// ---------- إدارة (داشبورد سين) ----------
export async function listPendingWithdrawals(): Promise<Withdrawal[]> {
  const { data, error } = await supabase.from('withdrawal_requests').select('*').eq('status', 'pending').order('requested_at', { ascending: true });
  if (error) throw error;
  return (data || []) as Withdrawal[];
}

export async function processWithdrawal(requestId: string, approve: boolean, note = ''): Promise<void> {
  const { error } = await supabase.rpc('process_withdrawal', { p_request: requestId, p_approve: approve, p_note: note });
  if (error) throw error;
}
