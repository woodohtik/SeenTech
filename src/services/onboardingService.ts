import { supabase } from '../lib/supabase/client';
import { formatSaudiPhone } from '../utils/phoneUtils';
import { logEmployeeAction } from './employeeAuditService';
import { celebrate } from '../components/celebrate/celebrate';

/**
 * The setup screen's save (seen-full-live-audit-2026-12-02-task.md, H1 point
 * 6). It was a chain of writes from the browser -- user, shop, branch, staff
 * -- and a failure in the middle left half of it saved. Now one database
 * function, public.complete_onboarding: all of it, or none of it.
 */
export type OnboardingForm = {
  shopName: string;
  phone?: string;
  address: string;
  city: string;
  taxStatus?: 'registered' | 'unregistered';
  taxNumber?: string;
  inventoryStrategy?: string;
  defaultLayout?: string;
  logoUrl?: string;
  vertical?: string;
  [key: string]: unknown;
};

/** M1: «مسجل في ضريبة القيمة المضافة» needs the 15-digit VAT number. */
export function vatNumberMissing(data: { taxStatus?: string; taxNumber?: string }): boolean {
  return data.taxStatus === 'registered' && !/^\d{15}$/.test((data.taxNumber || '').trim());
}

export function onboardingPayload(data: OnboardingForm, mainBranchName: string) {
  return {
    shopName: (data.shopName || '').trim(),
    phone: data.phone ? formatSaudiPhone(data.phone) : '',
    address: data.address || '',
    city: (data.city || '').trim(), // M2: it was asked for and not saved
    taxStatus: data.taxStatus || 'unregistered',
    taxNumber: (data.taxNumber || '').trim(),
    inventoryStrategy: data.inventoryStrategy || 'centralized',
    defaultLayout: data.defaultLayout || 'sidebar',
    logoUrl: data.logoUrl || '',
    vertical: data.vertical || '',
    mainBranchName,
  };
}

/** Saves the setup; returns the shop's id. Throws the database error as it is. */
export async function completeOnboarding(data: OnboardingForm, mainBranchName: string): Promise<string> {
  const { data: tenantId, error } = await supabase.rpc('complete_onboarding', { p: onboardingPayload(data, mainBranchName) });
  if (error) throw error;
  if (!tenantId) throw new Error('complete_onboarding returned no shop');
  void celebrate('setup_done'); // «حسابك جاهز», shown once the app is on screen (seen-first-time-celebrations-task.md)
  return tenantId as string;
}

/**
 * The shop's first log line, «setup done», under the owner's staff row the setup just made.
 * It went in under the login's id, and staff_id is a staff row's: every new shop's insert was
 * refused (409, seen-customer-videos-task.md). No row found, nothing is sent.
 */
export async function logSetupDone(tenantId: string, uid: string, shopName: string, details: string): Promise<void> {
  const { data } = await supabase.from('staff').select('id').eq('tenant_id', tenantId).eq('uid', uid).maybeSingle();
  const staffId = (data as { id?: string } | null)?.id;
  if (staffId) await logEmployeeAction(tenantId, staffId, shopName, 'security', details);
}
