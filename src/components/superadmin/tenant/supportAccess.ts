/**
 * Entering a shop as support, moved as-is from AdminTailors.tsx's drawer
 * (seen-admin-tenant-page-task.md): with the shop's approval (a request it answers), or straight in,
 * recorded as what it is. Both are the super admin's in the database (start_support_session,
 * support_access_requests).
 */
import { supabase } from '../../../lib/supabase/client';
import { startSupportSession } from '../../../services/impersonationService';

export type SupportOutcome = 'entered' | 'audit_failed' | 'rejected' | 'expired' | 'error';

function enterShop(tenantId: string) {
  localStorage.setItem('impersonatedTenantId', tenantId);
  localStorage.setItem('tenant_id', tenantId);
  window.location.href = '/dashboard';
}

/** Straight in: refused unless the session is written to the audit log first. */
export async function enterWithoutApproval(tenantId: string): Promise<SupportOutcome> {
  try {
    const logged = await startSupportSession(tenantId);
    if (!logged) return 'audit_failed';
    enterShop(tenantId);
    return 'entered';
  } catch {
    return 'error';
  }
}

/**
 * Asks the shop's owner; waits up to 15 minutes for the answer. `onSent` fires once the request is
 * in, and the promise settles with the answer.
 */
export async function requestApproval(
  tenantId: string,
  requester: { id: string; name: string },
  onSent: () => void,
): Promise<SupportOutcome> {
  const { data: req, error } = await supabase
    .from('support_access_requests')
    .insert({
      tenant_id: tenantId,
      saas_user_id: requester.id,
      saas_user_name: requester.name,
      status: 'pending',
      requested_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 15 * 60000).toISOString(),
    })
    .select()
    .single();
  if (error || !req) return 'error';
  onSent();

  return new Promise<SupportOutcome>((resolve) => {
    const interval = setInterval(async () => {
      const { data } = await supabase.from('support_access_requests').select('status').eq('id', req.id).single();
      const status = data?.status || 'pending';
      if (status === 'pending') return;
      clearInterval(interval);
      clearTimeout(expiry);
      if (status !== 'approved') return resolve('rejected');
      const logged = await startSupportSession(tenantId, req.id);
      if (logged !== 'explicit') return resolve('audit_failed');
      enterShop(tenantId);
      resolve('entered');
    }, 3000);
    const expiry = setTimeout(() => {
      clearInterval(interval);
      resolve('expired');
    }, 15 * 60000);
  });
}
