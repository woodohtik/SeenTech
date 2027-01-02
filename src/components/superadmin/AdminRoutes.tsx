import React from 'react';
import { Routes, Route, Navigate, useParams } from 'react-router-dom';
import RoleGuard from '../RoleGuard';
import ErrorBoundary from '../ErrorBoundary';

/**
 * The platform's pages (/admin/*), each behind its roles. Moved as-is from
 * App.tsx (seen-superadmin-audit-2026-12-10-task.md, rule 6: App.tsx is over
 * its cap); SaaSLayout wraps them there.
 */
const SuperAdminDashboard = React.lazy(() => import('../SuperAdminDashboard'));
const AdminTailors = React.lazy(() => import('../AdminTailors'));
const AdminTenantLicenses = React.lazy(() => import('../AdminTenantLicenses'));
const SaaSReports = React.lazy(() => import('../SaaSReports'));
const SaaSAuditLogs = React.lazy(() => import('../SaaSAuditLogs'));
const SaaSSystemSettings = React.lazy(() => import('../SaaSSystemSettings'));
const AssistantCentre = React.lazy(() => import('./assistant/AssistantCentre'));
const SaaSWithdrawals = React.lazy(() => import('../SaaSWithdrawals'));
const SubscriptionRequestsAdminManager = React.lazy(() => import('../SubscriptionRequestsAdminManager'));
const OnlinePaymentsPage = React.lazy(() => import('./OnlinePayments'));
const AdminLeadsPage = React.lazy(() => import('./AdminLeadsPage'));
const AdminBlogEditor = React.lazy(() => import('../admin/BlogAdminScreen'));
const SaaSTeamManagement = React.lazy(() => import('../SaaSTeamManagement'));
const TenantPage = React.lazy(() => import('./tenant/TenantPage'));
const RolePermissionsSettings = React.lazy(() =>
  import('../RolePermissionsSettings').then((m) => ({ default: m.RolePermissionsSettings })));

/** The old analytics page is a tab of the shop's page now (seen-admin-tenant-page-task.md). */
function AnalyticsToTab() {
  const { tenantId } = useParams();
  return <Navigate to={`/admin/tailors/${tenantId}?tab=analytics`} replace />;
}

/** Wraps a route element in an inline ErrorBoundary so one page crashing never takes down the rest of the app. */
function RouteBoundary({ children }: { children: React.ReactNode }) {
  return <ErrorBoundary variant="inline">{children}</ErrorBoundary>;
}

export default function AdminRoutes() {
  return (
    <Routes>
      <Route path="/dashboard" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales', 'support_tech']}>
            <SuperAdminDashboard />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/tailors" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales', 'support_tech']}>
            <AdminTailors />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/licenses" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales', 'support_tech']}>
            <AdminTenantLicenses />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/roles" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin']}>
            <RolePermissionsSettings isSuperAdmin={true} />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/tailors/:tenantId" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales', 'support_tech']}>
            <TenantPage />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/tailors/:tenantId/analytics" element={<AnalyticsToTab />} />
      <Route path="/reports" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin', 'billing_admin', 'sales']}>
            <SaaSReports />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/withdrawals" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin', 'billing_admin']}>
            <SaaSWithdrawals />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/subscriptions" element={
        <RouteBoundary>
          {/* The billing admin too (seen-superadmin-audit-2026-12-10-task.md,
              phase 2 item 10): approve/reject_subscription_request allow
              app_is_platform_billing() (20270224000000). */}
          <RoleGuard allowedRoles={['super_admin', 'billing_admin']}>
            <SubscriptionRequestsAdminManager />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/payments" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin', 'billing_admin']}>
            <OnlinePaymentsPage />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/leads" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin']}>
            <AdminLeadsPage />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/audit" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin']}>
            <SaaSAuditLogs />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/blog" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin']}>
            <AdminBlogEditor />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/system" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin']}>
            <SaaSSystemSettings />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/assistant-settings" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin']}>
            <AssistantCentre />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="/team" element={
        <RouteBoundary>
          <RoleGuard allowedRoles={['super_admin']}>
            <SaaSTeamManagement />
          </RoleGuard>
        </RouteBoundary>
      } />
      <Route path="*" element={<Navigate to="/admin/dashboard" />} />
    </Routes>
  );
}
