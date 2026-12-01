import { supabase } from '../lib/supabase/client';
import { formatSaudiPhone } from '../utils/phoneUtils';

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
  return tenantId as string;
}
