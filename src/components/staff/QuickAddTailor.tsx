import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';
import { useDirection } from '../../lib/direction';
import type { Branch, Role } from '../../types';
import AddEmployeeModal from '../AddEmployeeModal';

/**
 * Adding a tailor without leaving the order (seen-merchant-trial-test-2026-11-26.md,
 * phase 2 item 1): the add-employee form, set to tailor. Opened by the
 * «إضافة خياط» row of the order's tailor list
 * (seen-splash-pickers-style-groups-google-signup-task.md, phase 3) -- the
 * parent owns open/close; there is no button in here.
 */
export function QuickAddTailor({ open, onClose, onAdded, tenantId, currentStaffEmail }: {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
  tenantId: string;
  currentStaffEmail?: string;
}) {
  const { t } = useDirection();
  const [branches, setBranches] = useState<Branch[]>([]);

  useEffect(() => {
    if (!open || branches.length) return;
    supabase.from('branches').select('id, name, is_main').eq('tenant_id', tenantId).then(({ data }) => {
      setBranches(((data || []) as any[]).map((b) => ({ ...b, id: b.id, name: b.name })) as Branch[]);
    });
  }, [open, tenantId, branches.length]);

  const roles = [{ id: 'tailor', roleKey: 'tailor', name: t('common.roles.tailor'), tenantId: null, description: '', permissions: {}, isDefault: true, createdAt: '' }] as unknown as Role[];

  return (
    <AddEmployeeModal
      isOpen={open}
      onClose={onClose}
      tenantId={tenantId}
      roles={roles}
      branches={branches}
      presetRole="tailor"
      currentStaffEmail={currentStaffEmail}
      onSuccess={() => { onClose(); onAdded(); }}
    />
  );
}
