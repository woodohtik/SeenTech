import { useEffect } from 'react';
import { supabase } from '../../lib/supabase/client';
import { handleFirestoreError, OperationType } from '../../lib/appErrors';
import type { Order, Role, Branch, PermissionsMap } from '../../types';
import { DEFAULT_ROLES, isMerchantRole } from '../../services/permissionService';
import type { StaffMember } from './staffMember';

/*
 * seen-split-large-files-task.md, wave D: what the staff screen loads -- the
 * staff (never pin_hash), roles, PINs through the admin-only route, orders,
 * branches, overrides, and the realtime channels -- moved out of Staff.tsx
 * as it was, with the same queries and the same timing. The state stays in
 * Staff.tsx; the loaders it calls again after a save come back from here.
 * Pinned by useStaffData.test.tsx.
 */

export function useStaffData({
  tenantId,
  setStaff,
  setOrders,
  setRoles,
  setBranches,
  setLoading,
  setOverrides,
  setStaffPins,
}: {
  tenantId: string | undefined;
  setStaff: (v: StaffMember[]) => void;
  setOrders: (v: Order[]) => void;
  setRoles: (v: Role[]) => void;
  setBranches: (v: Branch[]) => void;
  setLoading: (v: boolean) => void;
  setOverrides: (v: Record<string, Partial<PermissionsMap>>) => void;
  setStaffPins: (v: Record<string, string>) => void;
}) {
  const fetchRoles = async () => {
    if (!tenantId) return;
    const { data, error } = await supabase
      .from('roles')
      .select('*')
      .or(`tenant_id.is.null,tenant_id.eq.${tenantId}`);
    
    if (error) {
      handleFirestoreError(error, OperationType.LIST, 'roles');
    } else {
      const combinedMap = new Map<string, Role>();

      // 1. Seed base default roles
      Object.entries(DEFAULT_ROLES).forEach(([key, roleInfo]) => {
        if (roleInfo.category === 'merchant' || isMerchantRole(key)) {
          combinedMap.set(key, {
            id: key,
            name: roleInfo.name,
            description: roleInfo.description,
            roleKey: key,
            permissions: roleInfo.permissions,
            tenantId: null,
            isDefault: true,
            createdAt: new Date().toISOString(),
            category: 'merchant'
          });
        }
      });

      // 2. Override with DB roles
      (data || []).forEach(d => {
        const key = d.role_key || d.id;
        const defaultCategory = DEFAULT_ROLES[key]?.category;
        if (defaultCategory === 'merchant' || isMerchantRole(key) || d.tenant_id) {
          combinedMap.set(key, {
            ...d,
            tenantId: d.tenant_id,
            roleKey: key,
            createdAt: d.created_at,
            updatedAt: d.updated_at,
            category: 'merchant'
          } as Role);
        }
      });

      setRoles(Array.from(combinedMap.values()));
    }
  };

  const fetchOverrides = async () => {
    if (!tenantId) return;
    const { data } = await supabase
      .from('user_permission_overrides')
      .select('*')
      .eq('tenant_id', tenantId);

    if (data) {
      const overridesData: Record<string, Partial<PermissionsMap>> = {};
      data.forEach(item => {
        overridesData[item.staff_id] = item.overrides;
      });
      setOverrides(overridesData);
    }
  };

  // Fetched through a dedicated admin-only server route, never via a direct
  // client query against `staff` -- its RLS scopes SELECT by tenant only
  // (not by role), so a plain client-side select('pin_hash') would let any
  // staff member, down to a cashier, read every coworker's login PIN.
  const fetchStaffPins = async () => {
    if (!tenantId) return;
    try {
      const attempt = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        return fetch('/api/staff/pins', {
          headers: { Authorization: `Bearer ${session?.access_token || ''}` },
        });
      };

      let res = await attempt();
      // A freshly (re)mounted screen can call this before the just-restored
      // session has a valid access token attached yet, which the server
      // rejects with 401 -- that used to just silently leave the PIN column
      // empty until something else happened to trigger a refetch. Refresh
      // once and retry before giving up.
      if (res.status === 401) {
        await supabase.auth.refreshSession();
        res = await attempt();
      }
      if (!res.ok) return;

      const payload = await res.json().catch(() => null);
      const map: Record<string, string> = {};
      (payload?.pins || []).forEach((p: { id: string; pin: string | null; legacy?: boolean }) => {
        map[p.id] = p.legacy ? 'legacy' : (p.pin || '');
      });
      setStaffPins(map);
    } catch {
      // Non-critical display data -- leave whatever was already loaded.
    }
  };

  // Also the screen's to call after adding someone: `staff` is not in the realtime publication (its rows
  // carry pin_hash), so «staff-changes» alone never brought a new person in (seen-customer-videos-fix-task.md).
  const fetchStaff = async () => {
    if (!tenantId) return;
    // SECURITY: explicitly exclude pin_hash — this list is readable by any
    // staff member of the tenant (RLS scopes by tenant only, not role),
    // and a leaked bcrypt hash of a 4-digit PIN is trivially
    // brute-forceable offline. Never select('*') on `staff` for a
    // multi-row listing.
    const { data, error } = await supabase
      .from('staff')
      .select('id, tenant_id, uid, name, email, phone, role, role_id, branch_id, status, must_change_pin, is_test, commission_type, commission_value, has_seen_onboarding, created_at, updated_at')
      .eq('tenant_id', tenantId);
    
    if (error) {
      handleFirestoreError(error, OperationType.LIST, 'staff');
    } else {
      const [{ data: rolesData }, { data: pinRows }] = await Promise.all([
        supabase
          .from('roles')
          .select('*')
          .or(`tenant_id.is.null,tenant_id.eq.${tenantId}`),
        // Presence-only check (never the hash itself) so the UI can show
        // "PIN configured" without ever fetching pin_hash values -- via RPC
        // since SELECT on pin_hash (including filtering by it) is revoked
        // for anon/authenticated at the DB level now.
        supabase.rpc('staff_ids_with_pin_set', { p_tenant_id: tenantId }).then(({ data }) => ({ data: (data || []).map((id: string) => ({ id })) })),
      ]);
      const rolesMap = new Map(rolesData?.map(r => [r.id, r.role_key]) || []);
      const hasPinSet = new Set((pinRows || []).map((r: any) => r.id));

      setStaff(data.map(d => {
        const actualRole = d.role_id ? (rolesMap.get(d.role_id) || d.role) : d.role;
        return {
          ...d,
          role: actualRole,
          tenantId: d.tenant_id,
          branchId: d.branch_id,
          roleId: d.role_id,
          // SECURITY: never expose another staff member's bcrypt pin_hash
          // to the client — this list is fetched by any staff member of
          // the tenant (RLS scopes by tenant only, not role), and the tiny
          // 4-digit PIN keyspace makes an exposed hash trivially
          // brute-forceable offline. Only a has-a-PIN-set marker is needed
          // here (every read site only checks truthiness).
          pin: hasPinSet.has(d.id) ? 'set' : undefined,
          mustChangePin: d.must_change_pin,
          isTest: d.is_test,
          createdAt: d.created_at,
          updatedAt: d.updated_at
        } as StaffMember;
      }));
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!tenantId) return;

    // Supabase real-time subscriptions
    const staffChannel = supabase
      .channel('staff-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff', filter: `tenant_id=eq.${tenantId}` }, () => {
        fetchStaff();
        fetchStaffPins();
      })
      .subscribe();

    const rolesChannel = supabase
      .channel('roles-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'roles' }, () => {
        fetchRoles();
      })
      .subscribe();

    const overridesChannel = supabase
      .channel('overrides-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_permission_overrides', filter: `tenant_id=eq.${tenantId}` }, () => {
        fetchOverrides();
      })
      .subscribe();

    const fetchOrders = async () => {
      const { data } = await supabase
        .from('orders')
        .select('*')
        .eq('tenant_id', tenantId);
      if (data) {
        setOrders(data.map(d => ({
          ...d,
          customerId: d.customer_id,
          customerName: d.customer_name,
          orderDate: d.order_date,
          totalAmount: d.total_amount,
          paidAmount: d.paid_amount,
          remainingAmount: d.remaining_amount,
          branchId: d.branch_id,
          orderNumber: d.order_number,
          createdAt: d.created_at,
          updatedAt: d.updated_at,
          assignedTo: d.assigned_to
        }) as Order));
      }
    };

    const fetchBranches = async () => {
      const { data } = await supabase
        .from('branches')
        .select('*')
        .eq('tenant_id', tenantId);
      if (data) setBranches(data.map(d => ({
        ...d,
        tenantId: d.tenant_id,
        isMain: d.is_main,
        createdAt: d.created_at,
        updatedAt: d.updated_at
      }) as Branch));
    };

    fetchStaff();
    fetchStaffPins();
    fetchOrders();
    fetchRoles();
    fetchBranches();
    fetchOverrides();

    return () => {
      supabase.removeChannel(staffChannel);
      supabase.removeChannel(rolesChannel);
      supabase.removeChannel(overridesChannel);
    };
  }, [tenantId]);

  return { fetchRoles, fetchOverrides, fetchStaffPins, fetchStaff };
}
