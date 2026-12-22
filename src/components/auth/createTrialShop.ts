/**
 * Sign-up's shop (moved from Login.tsx): the shop on the free plan under the owner's name, its main
 * branch, its owner (who sets a PIN after the setup) and the setup request at step 1 -- as before.
 *
 * seen-trial-skip-setup-task.md, phase 2: then the activity chosen on the sign-up screen is saved
 * with start_trial_shop (its modules and starter kit, no PIN yet). If that fails, sign-up still goes
 * on; the activity is kept on this device and the setup screen asks for it as before.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

/** The activity sign-up could not save, for the setup screen (cleared once the setup is saved). */
export const TRIAL_VERTICAL_UNSAVED = 'seen.trialVerticalUnsaved';
/** Window event: the activity was not saved (ToastContext says so). */
export const TRIAL_VERTICAL_UNSAVED_EVENT = 'seen-trial-vertical-unsaved';

export interface TrialShopInput {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  vertical: string;
  branchName: string;
  branchArea: string;
  /** Right after the shop exists (the referral code is recorded against it). */
  onTenant?: (tenantId: string) => void;
}

export async function createTrialShop(supabase: SupabaseClient, input: TrialShopInput): Promise<{ tenantId: string; verticalSaved: boolean }> {
  const { userId, fullName, email, phone, vertical, branchName, branchArea } = input;

  const { data: tenantData, error: tenantError } = await supabase
    .from('tenants')
    .insert({ name: fullName, owner_email: email, owner_uid: userId, phone, status: 'active', plan_id: 'free', inventory_strategy: 'centralized' })
    .select('id')
    .single();
  if (tenantError) throw tenantError;
  const tenantId = (tenantData as { id: string }).id;
  input.onTenant?.(tenantId);

  const { data: branchData, error: branchError } = await supabase
    .from('branches')
    .insert({ tenant_id: tenantId, name: branchName, location: branchArea, phone, type: 'store', is_main: true })
    .select('id')
    .single();
  if (branchError) throw branchError;
  const branchId = (branchData as { id: string }).id;

  const { error: staffError } = await supabase
    .from('staff')
    .insert({ tenant_id: tenantId, uid: userId, name: fullName, email, phone, role: 'owner', status: 'active', branch_id: branchId, must_change_pin: true });
  if (staffError) throw staffError;

  const { error: requestError } = await supabase
    .from('tailor_requests')
    .insert({ name: fullName, phone, email, uid: userId, tenant_id: tenantId, status: 'approved', created_at: new Date().toISOString(), onboarding_step: 1 });
  if (requestError) throw requestError;

  // The activity, its modules and its starter kit (men's tailoring has no starter kit to add).
  let verticalSaved = false;
  try {
    const { error } = await supabase.rpc('start_trial_shop', { p_vertical: vertical, p_starter: vertical !== 'mens_tailoring' });
    verticalSaved = !error;
    if (error) console.error('[signup] the activity was not saved:', error);
  } catch (err) {
    console.error('[signup] the activity was not saved:', err);
  }
  if (verticalSaved) localStorage.removeItem(TRIAL_VERTICAL_UNSAVED);
  else localStorage.setItem(TRIAL_VERTICAL_UNSAVED, vertical);
  return { tenantId, verticalSaved };
}
