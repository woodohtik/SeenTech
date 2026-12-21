import React, { useState, useEffect } from 'react';
import { downloadFile, exportTenantData, toCsv } from '../services/tenantExportService';
import {
  CheckCircle,
  XCircle,
  Clock,
  Users,
  ShieldAlert,
  Calendar,
  BadgeCheck,
  Download,
  Store,
  Ban,
  Filter,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { supabase } from '../lib/supabase/client';
import { useSearchParams } from 'react-router-dom';
import { Tenant, Plan } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { SmartSelect } from './ui/SmartSelect';
import type { Vertical } from '../types/expansion';
import { localizedVerticalName } from '../utils/verticalLabels';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm } from '../contexts/ConfirmContext';
import { useTranslation } from 'react-i18next';
import { localeOf } from '../lib/direction';
import i18n from '../i18n/config';
import { getPlanName as getPlanNameShared } from '../utils/tenantSubscription';
import { useQueryClient } from '@tanstack/react-query';
import { StatCard } from './ui/StatCard';
import SubscriberList from './superadmin/SubscriberList';
import { ShopFilterBar } from './superadmin/ShopListParts';
import { ADMIN_KEYS, useAdminPlans, useAdminTenants, useRevenueReport } from './superadmin/adminData';
import { buildShopRows, filterShopRows, shopCounts, type ShopFilter } from './superadmin/shopRows';
import { filtersFromParams, filtersToParams, type ListFilters } from './superadmin/listFilters';
import { ownMessageOr } from '../lib/userFacingError';

/** A deleted shop's order photos, removed on the server (seen-order-images-upload-task.md, phase 5). */
async function removeShopOrderImages(tenantId: string): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  await fetch(`/api/super-admin/tenants/${tenantId}/order-images`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${session?.access_token || ''}` },
  }).catch(() => undefined);
}

/**
 * «إدارة المشتركين»: the shops, their counts and the trash. A shop opens its own page,
 * /admin/tailors/:id (seen-admin-tenant-page-task.md): the window, the drawer and their actions
 * are there now, and the list's search and filters are in the link for the way back.
 */
export default function AdminTailors() {
  const { t } = useTranslation();
  const { dbUser } = useAuth();
  const userRole = dbUser?.role;
  const { promptText } = useConfirm();
  const { i18n: i18nInst } = useTranslation();
  // seen-verticals-readiness-task.md Phase 7: the shops' activities.
  const [verticals, setVerticals] = useState<Vertical[]>([]);
  useEffect(() => {
    supabase.from('verticals').select('*').order('sort').then(({ data }) => setVerticals((data || []) as Vertical[]));
  }, []);
  const verticalName = (key?: string | null) =>
    localizedVerticalName(verticals.find((v) => v.key === (key || 'mens_tailoring')), i18nInst.language) || key || '';
  const [tenants, setTenants] = useState<Tenant[]>([]);
  // seen-superadmin-audit-2026-12-10-task.md, phase 4: the shops, plans and
  // revenue report are the platform screens' shared reads (adminData.ts).
  const qc = useQueryClient();
  const { data: tenantsData } = useAdminTenants();
  const { data: adminPlans = [] } = useAdminPlans();
  const plans: Plan[] = adminPlans;
  const { data: revenueReport } = useRevenueReport();
  useEffect(() => {
    if (tenantsData) setTenants(tenantsData);
  }, [tenantsData]);

  // The search and filters, in the link (?q=&status=&vertical=). The header's quick search
  // (SaaSLayout.tsx) lands here with ?q= too.
  const [params, setParams] = useSearchParams();
  const filters = filtersFromParams(params);
  const setFilters = (patch: Partial<ListFilters>) => setParams(filtersToParams({ ...filters, ...patch }), { replace: true });
  const shopFilter: ShopFilter = { search: filters.search, hideTest: filters.hideTest, unpaidOnly: filters.unpaidOnly };
  const statusFilter = filters.status;
  const verticalFilter = filters.vertical;

  const [toast, setToast] = useState<{message: string, type: 'success'|'error'} | null>(null);
  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const [confirmDialog, setConfirmDialog] = useState<{title: string, onConfirm: () => void} | null>(null);
  // seen-ux-fixes-batch-task.md trash-bin feature -- unified here from the
  // other, now-retired tenant screen (SuperAdminDashboard.tsx's own Tenants
  // tab). "Delete" never calls a real DELETE directly; every FK referencing
  // tenants.id across the schema is ON DELETE CASCADE/SET NULL, so trash_tenant/
  // restore_tenant/permanently_delete_tenant (20261028000000_tenant_trash_bin.sql)
  // are the only paths that ever touch this. Moving a shop to the trash is on its page now.
  const [trashViewOpen, setTrashViewOpen] = useState(false);
  const [deletingTenantId, setDeletingTenantId] = useState<string | null>(null);

  useEffect(() => {
    const tenantChannel = supabase.channel('tenants_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tenants' }, () => void qc.invalidateQueries({ queryKey: ADMIN_KEYS.tenants }))
      .subscribe();
    return () => {
      supabase.removeChannel(tenantChannel);
    };
  }, [qc]);

  // P5 (PLATFORM-08): a shop's records, saved by the server and downloaded --
  // required before a permanent delete.
  const [exportingTenantId, setExportingTenantId] = useState<string | null>(null);
  const handleExportTenant = async (tenant: Tenant) => {
    setExportingTenantId(tenant.id);
    try {
      await exportTenantData(tenant.id, tenant.name);
      showToast(t('saas.tenants.export_done'), 'success');
    } catch (err) {
      console.error('Error exporting tenant:', err);
      showToast(t('saas.tenants.export_failed'), 'error');
    } finally {
      setExportingTenantId(null);
    }
  };

  const handleExportTenantList = () => {
    const rows = tenants.map((tn) => ({
      id: tn.id, name: tn.name, owner_email: tn.ownerEmail, plan: tn.planId,
      created_at: tn.createdAt, trashed_at: tn.trashedAt || '',
    }));
    downloadFile(`seen-tenants-${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(rows, ['id', 'name', 'owner_email', 'plan', 'created_at', 'trashed_at']), 'text/csv;charset=utf-8');
  };

  const handleRestoreTenant = (tenant: Tenant) => {
    if (userRole !== 'super_admin') {
      showToast(t('saas.unauthorized_action'), 'error');
      return;
    }
    setConfirmDialog({
      title: t('saas.tenants.restore_confirm', {
        name: tenant.name,
        defaultValue: `استعادة "${tenant.name}" من سلة المهملات؟ سيستعيد الوصول لنظامه فوراً.`,
      }),
      onConfirm: async () => {
        setConfirmDialog(null);
        setDeletingTenantId(tenant.id);
        try {
          const { error } = await supabase.rpc('restore_tenant', { p_tenant_id: tenant.id });
          if (error) throw error;
          setTenants(prev => prev.map(t2 => (t2.id === tenant.id ? { ...t2, trashedAt: null, trashedBy: null } as Tenant : t2)));
          showToast(t('saas.tenants.restored_success', 'تمت استعادة التاجر'), 'success');
          // restore_tenant logs it itself (saas_security_logs).
        } catch (err) {
          console.error('Error restoring tenant:', err);
          showToast(t('saas.tenants.restore_failed', 'تعذّرت استعادة التاجر'), 'error');
        } finally {
          setDeletingTenantId(null);
        }
      }
    });
  };

  const handlePermanentlyDeleteTenant = async (tenant: Tenant) => {
    if (userRole !== 'super_admin') {
      showToast(t('saas.unauthorized_action'), 'error');
      return;
    }
    const typed = await promptText({
      title: t('saas.tenants.permanent_delete_title', 'حذف نهائي — لا يمكن التراجع'),
      description: t('saas.tenants.permanent_delete_desc', {
        name: tenant.name,
        defaultValue: `هذا سيمسح كل بيانات "${tenant.name}" نهائياً (الطلبات، الفواتير، المخزون، كل شيء) ولا يمكن التراجع عنه إطلاقاً. اكتب اسم التاجر بالضبط للتأكيد:`,
      }),
      placeholder: tenant.name,
      confirmLabel: t('saas.tenants.permanent_delete_confirm_label', 'حذف نهائي'),
    });
    if (typed === null) return;
    if (typed !== tenant.name) {
      showToast(t('saas.tenants.name_mismatch', 'الاسم المكتوب لا يطابق اسم التاجر بالضبط'), 'error');
      return;
    }
    setDeletingTenantId(tenant.id);
    try {
      const { error } = await supabase.rpc('permanently_delete_tenant', { p_tenant_id: tenant.id, p_confirm_name: typed });
      if (error) throw error;
      void removeShopOrderImages(tenant.id);
      setTenants(prev => prev.filter(t2 => t2.id !== tenant.id));
      showToast(t('saas.tenants.permanently_deleted_success', 'تم حذف التاجر نهائياً'), 'success');
      // P6 (PLATFORM-09): the server logs the deletion itself (saas_security_logs).
    } catch (err) {
      console.error('Error permanently deleting tenant:', err);
      // P5 (PLATFORM-08): "export first" is the server's own words -- show them.
      const e = err as { code?: string; message?: string };
      showToast(ownMessageOr(e, t('saas.tenants.permanent_delete_failed', 'تعذّر الحذف النهائي')), 'error');
    } finally {
      setDeletingTenantId(null);
    }
  };

  const getPlanName = (planId: string) =>
    getPlanNameShared(plans, planId, t('saas.tenants.custom_plan'));

  // seen-superadmin-audit-2026-12-10-task.md, phase 2: the counts from each
  // shop's real state; test shops (is_test) are not counted.
  const shopRows = buildShopRows(tenants, revenueReport?.unpaidPaidPlan ?? []);
  const counts = shopCounts(shopRows);
  const visibleRows = filterShopRows(shopRows, shopFilter).filter((r) => {
    const matchesStatus = statusFilter === 'all' || r.tenant.status === statusFilter;
    const matchesVertical = verticalFilter === 'all' || ((r.tenant as any).vertical || 'mens_tailoring') === verticalFilter;
    return matchesStatus && matchesVertical;
  });
  const unpaidCount = shopRows.filter((r) => r.unpaid && !(shopFilter.hideTest && r.isTest)).length;

  return (
    <div className="space-y-10">
      <header className="flex flex-col main-720:flex-row justify-between items-start main-720:items-center gap-6">
        <div>
          <h2 className="text-3xl font-black text-content flex items-center gap-3">
            <Users className="text-brand" size={32} />
            {t('saas.tenants.title')}
          </h2>
          <p className="text-content-muted font-bold text-sm mt-1">{t('saas.tenants.subtitle')}</p>
        </div>
      </header>

      {/* Phase 2 item 2: four counts from the real state (no charts). */}
      <div className="grid grid-cols-2 main-900:grid-cols-4 gap-4" data-subscriber-counts>
        <StatCard label={t('saas.console.count.paid')} value={String(counts.paid)} icon={<BadgeCheck size={22} className="text-success" />} />
        <StatCard label={t('saas.console.count.trial')} value={String(counts.trial)} icon={<Clock size={22} className="text-info" />} />
        <StatCard label={t('saas.console.count.ending_soon')} value={String(counts.endingSoon)} icon={<Calendar size={22} className="text-warning" />} />
        <StatCard label={t('saas.console.count.locked')} value={String(counts.locked)} icon={<Ban size={22} className="text-danger" />} />
      </div>

      {(
        <motion.div
          key="tenants-tab"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-10"
        >
          {/* Filters & Actions */}
          <div className="bg-surface p-5 rounded-2xl border border-border shadow-sm flex flex-col main-1280:flex-row justify-between items-start gap-4">
            <div className="flex-1 w-full min-w-0">
              <ShopFilterBar filter={shopFilter} onChange={(f) => setFilters({ search: f.search, hideTest: f.hideTest, unpaidOnly: f.unpaidOnly })} unpaidCount={unpaidCount}>
              <SmartSelect
                value={statusFilter}
                onChange={(status) => setFilters({ status })}
                startIcon={Filter}
                className="w-auto min-w-[160px] rounded-xl"
                options={[
                  { value: 'all', label: t('saas.tenants.all_statuses') },
                  { value: 'active', label: t('common.active') },
                  { value: 'inactive', label: t('settings_page.staff.permissions.disabled') },
                ]}
              />
              {/* By activity, with the number of shops on each (Phase 7). */}
              <SmartSelect
                value={verticalFilter}
                onChange={(vertical) => setFilters({ vertical })}
                startIcon={Store}
                className="w-auto min-w-[180px] rounded-xl"
                options={[
                  { value: 'all', label: `${t('saas.tenants.all_verticals', 'كل الأنشطة')} (${tenants.filter((x) => !x.trashedAt).length})` },
                  ...verticals.map((v) => ({
                    value: v.key,
                    label: `${verticalName(v.key)} (${tenants.filter((x) => !x.trashedAt && ((x as any).vertical || 'mens_tailoring') === v.key).length})`,
                  })),
                ]}
              />
              </ShopFilterBar>
            </div>
            
            <div className="flex gap-2">
              <button
                onClick={() => setTrashViewOpen(v => !v)}
                className={cn(
                  "px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 transition-all border",
                  trashViewOpen
                    ? "bg-[var(--seen-danger-bg)] text-danger border-danger/30"
                    : "bg-surface-muted border-border hover:bg-border"
                )}
              >
                <Trash2 size={18} />
                {t('saas.tenants.trash_bin', 'سلة المهملات')} ({tenants.filter(t => !!t.trashedAt).length})
              </button>

              <button
                type="button"
                onClick={handleExportTenantList}
                className="px-6 py-3 bg-surface-muted border border-border rounded-2xl font-bold text-sm flex items-center gap-2 hover:bg-border transition-all"
              >
                <Download size={18} />
                {t('saas.tenants.export_data')}
              </button>
            </div>
          </div>

          {trashViewOpen ? (
            <div className="bg-surface rounded-3xl border border-border shadow-sm divide-y divide-border">
              {tenants.filter(t => !!t.trashedAt).length === 0 && (
                <div className="p-8 text-center text-sm text-content-muted font-bold">
                  {t('saas.tenants.trash_empty', 'سلة المهملات فارغة')}
                </div>
              )}
              {tenants.filter(t => !!t.trashedAt).map(tenant => (
                <div key={tenant.id} className="p-5 flex flex-col main-640:flex-row main-640:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="text-sm font-black text-content leading-tight">{tenant.name}</h4>
                    <p className="text-sm text-content-muted mt-0.5 font-bold">
                      {tenant.ownerEmail} · {t('saas.tenants.trashed_at_label', 'نُقل للسلة')}: {tenant.trashedAt ? new Date(tenant.trashedAt).toLocaleDateString(localeOf(i18n.language)) : '-'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={exportingTenantId === tenant.id || deletingTenantId === tenant.id}
                      onClick={() => handleExportTenant(tenant)}
                      className="flex items-center gap-1.5 px-4 py-2 bg-surface-muted text-content border border-border rounded-xl text-sm font-black hover:bg-border transition-all disabled:opacity-50"
                    >
                      <Download size={14} />
                      {t('saas.tenants.export_shop_data')}
                    </button>
                    <button
                      disabled={deletingTenantId === tenant.id}
                      onClick={() => handleRestoreTenant(tenant)}
                      className="flex items-center gap-1.5 px-4 py-2 bg-[var(--seen-success-bg)] text-success border border-success/20 rounded-xl text-sm font-black hover:bg-success/20 transition-all disabled:opacity-50"
                    >
                      <RotateCcw size={14} />
                      {t('saas.tenants.restore', 'استعادة')}
                    </button>
                    <button
                      disabled={deletingTenantId === tenant.id}
                      onClick={() => handlePermanentlyDeleteTenant(tenant)}
                      className="flex items-center gap-1.5 px-4 py-2 bg-[var(--seen-danger-bg)] text-danger border border-danger/20 rounded-xl text-sm font-black hover:bg-danger/20 transition-all disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                      {t('saas.tenants.permanent_delete', 'حذف نهائي')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
          <>

          <SubscriberList
            rows={visibleRows}
            planName={getPlanName}
            verticalName={verticalName}
          />
          </>
          )}
        </motion.div>
      )}

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
            className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-3 font-bold text-sm min-w-[300px] justify-center text-white ${toast.type === 'success' ? 'bg-success' : 'bg-danger'}`}
          >
            {toast.type === 'success' ? <CheckCircle size={20} /> : <XCircle size={20} />}
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Dialog */}
      <AnimatePresence>
        {confirmDialog && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setConfirmDialog(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-surface w-full max-w-md rounded-3xl shadow-2xl overflow-hidden relative z-10 border border-border flex flex-col p-8 text-center"
            >
              <div className="mx-auto w-16 h-16 bg-brand/10 text-brand rounded-full flex items-center justify-center mb-6">
                <ShieldAlert size={32} />
              </div>
              <h3 className="text-xl font-bold text-content mb-8 leading-relaxed">
                {confirmDialog.title}
              </h3>
              <div className="flex gap-4">
                <button
                  onClick={confirmDialog.onConfirm}
                  className="flex-1 bg-brand text-white py-3 rounded-xl font-bold hover:bg-brand/90 transition-all shadow-lg shadow-brand/20"
                >
                  {t('common.confirm')}
                </button>
                <button
                  onClick={() => setConfirmDialog(null)}
                  className="flex-1 bg-surface-muted text-content font-bold py-3 rounded-xl hover:bg-border transition-all border border-border"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
