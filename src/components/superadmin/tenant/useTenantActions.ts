/**
 * The shop's actions, as they were in AdminTailors.tsx's window, drawer and trash flow
 * (seen-admin-tenant-page-task.md): same database calls, same permissions there (the super admin).
 * The page only disables what the role may not use.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../../lib/supabase/client';
import { useToast } from '../../../contexts/ToastContext';
import { useConfirm } from '../../../contexts/ConfirmContext';
import { useAuth } from '../../../contexts/AuthContext';
import { exportTenantData } from '../../../services/tenantExportService';
import { logAdminAction } from '../../../services/adminActionLog';
import { ownMessageOr } from '../../../lib/userFacingError';
import { enterWithoutApproval, requestApproval, type SupportOutcome } from './supportAccess';
import type { TenantRow } from './tenantPageData';

export function useTenantActions(tenant: TenantRow, refresh: () => void) {
  const { t } = useTranslation();
  const toast = useToast();
  const { confirm, promptText } = useConfirm();
  const { dbUser } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);

  const say = (outcome: SupportOutcome) => {
    if (outcome === 'entered') return;
    const key = {
      audit_failed: 'saas.tenants.stealth_audit_log_failed',
      rejected: 'saas.tenants.access_rejected',
      expired: 'saas.tenants.access_request_expired',
      error: 'saas.tenants.access_request_error',
    }[outcome];
    toast.error(t(key));
  };

  const askShop = async () => {
    if (!dbUser) return;
    setBusy('support');
    const outcome = await requestApproval(
      tenant.id,
      { id: dbUser.id, name: dbUser.display_name || dbUser.email || 'Support' },
      () => toast.success(t('saas.tenants.access_request_sent')),
    );
    setBusy(null);
    say(outcome);
  };

  const enterDirect = async () => {
    const ok = await confirm({ title: t('saas.tenant_page.actions.enter_direct'), description: t('saas.tenant_page.enter_direct_confirm', { name: tenant.name }) });
    if (!ok) return;
    say(await enterWithoutApproval(tenant.id));
  };

  const isActive = tenant.status === 'active' || tenant.status === 'onboarding';
  const toggleStatus = async () => {
    const next = isActive ? 'inactive' : 'active';
    const ok = await confirm({
      description: isActive ? t('saas.tenants.confirm_deactivate_account', { name: tenant.name }) : t('saas.tenants.confirm_activate_account', { name: tenant.name }),
      danger: isActive,
    });
    if (!ok) return;
    setBusy('status');
    const { error } = await supabase.from('tenants').update({ status: next, updated_at: new Date().toISOString() }).eq('id', tenant.id);
    setBusy(null);
    if (error) return toast.error(error);
    void logAdminAction('toggle_tenant_status', `${tenant.id} (${tenant.name}): ${tenant.status} -> ${next}`);
    toast.success(isActive ? t('saas.tenants.account_deactivated') : t('saas.tenants.account_activated'));
    refresh();
  };

  const trash = async () => {
    const typed = await promptText({
      title: t('saas.tenants.trash_confirm_title'),
      description: t('saas.tenants.trash_confirm_desc', { name: tenant.name }),
      placeholder: tenant.name,
      confirmLabel: t('common.delete'),
    });
    if (typed === null) return;
    if (typed !== tenant.name) return toast.error(t('saas.tenants.name_mismatch'));
    setBusy('trash');
    const { error } = await supabase.rpc('trash_tenant', { p_tenant_id: tenant.id, p_confirm_name: typed });
    setBusy(null);
    if (error) return toast.error(t('saas.tenants.trash_failed'));
    toast.success(t('saas.tenants.trashed_success'));
    navigate('/admin/tailors');
  };

  const exportData = async () => {
    setBusy('export');
    try {
      await exportTenantData(tenant.id, tenant.name);
      toast.success(t('saas.tenants.export_done'));
    } catch {
      toast.error(t('saas.tenants.export_failed'));
    } finally {
      setBusy(null);
    }
  };

  const changeVertical = async (next: string, names: { from: string; to: string }) => {
    if (next === (tenant.vertical || 'mens_tailoring')) return;
    const ok = await confirm({
      title: t('saas.tenants.vertical_change_title'),
      description: t('saas.tenants.vertical_change_confirm', { shop: tenant.name, ...names }),
    });
    if (!ok) return;
    setBusy('vertical');
    const { error } = await supabase.rpc('admin_change_tenant_vertical' as never, { p_tenant_id: tenant.id, p_vertical: next } as never);
    setBusy(null);
    if (error) {
      return toast.error((error as { hint?: string }).hint === 'tenant_has_orders'
        ? t('saas.tenants.vertical_change_has_orders')
        : ownMessageOr(error, t('saas.tenant_page.save_failed')));
    }
    toast.success(t('saas.tenants.vertical_changed'));
    refresh();
  };

  return { busy, isActive, askShop, enterDirect, toggleStatus, trash, exportData, changeVertical };
}
