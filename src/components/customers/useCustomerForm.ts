/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 1: the customer
 * page's one form -- its fields, its checks and its save, moved as they were
 * from Customers.tsx. A new customer starts from NEW_CUSTOMER_FORM_VALUES, an
 * edited one from its stored data; a save writes customerSaveData's row.
 */
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { customerSchemaFor, type CustomerFormOutput, type CustomerFormValues } from '../../lib/validations';
import { useStaff } from '../../contexts/StaffContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useToast } from '../../contexts/ToastContext';
import { useSafeMutation } from '../../hooks/useSafeMutation';
import { logEmployeeAction } from '../../services/employeeAuditService';
import { customerSaveData, customerToFormValues, NEW_CUSTOMER_FORM_VALUES } from './customerFormData';
import type { Customer } from '../../types';
import { celebrate } from '../celebrate/celebrate';

export function useCustomerForm({ tenantId, customer, onSaved }: { tenantId: string; customer: Customer | null; onSaved: () => void }) {
  const { t } = useTranslation();
  const { formError } = useToast();
  const { currentStaff } = useStaff();
  const { checkPermission } = usePermissions(currentStaff);
  const queryClient = useQueryClient();

  const form = useForm<CustomerFormValues, unknown, CustomerFormOutput>({
    resolver: zodResolver(customerSchemaFor(customer?.phone)) as any, // a saved number left as is keeps passing
    defaultValues: (customer ? customerToFormValues(customer) : NEW_CUSTOMER_FORM_VALUES) as CustomerFormValues,
  });

  const save = useSafeMutation(
    async ({ customerData, id }: { customerData: any; id?: string }) => {
      if (id) {
        const { error } = await supabase.from('customers').update(customerData).eq('id', id);
        if (error) throw error;
        if (currentStaff) {
          await logEmployeeAction(tenantId, currentStaff.id, currentStaff.name, 'edit_measurements',
            t('customers.audit_edit_measurements', { name: customerData.name }));
        }
      } else {
        const { error } = await supabase.from('customers').insert(customerData);
        if (error) throw error;
        void celebrate('first_customer'); // «مبروك» the shop's first time (seen-first-time-celebrations-task.md)
      }
    },
    {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['customers', tenantId] });
        onSaved();
      },
    },
  );

  const onSubmit = async (data: any) => {
    if (!tenantId) return;
    const allowed = await checkPermission(customer ? 'customers.edit' : 'customers.create', t('customers.manage_customers'));
    if (!allowed) return;
    try {
      await save.mutateAsync({ customerData: customerSaveData(data, { tenantId, isNew: !customer }), id: customer?.id });
    } catch {
      // shown by the mutation's own handler
    }
  };

  const onInvalidSubmit = (formErrors: any) => {
    const missingFields: string[] = [];
    if (formErrors.name) missingFields.push(t('login.full_name'));
    if (formErrors.phone) missingFields.push(t('onboarding.fields.phone'));
    if (formErrors.companyName) missingFields.push(t('customers.company_name'));
    if (formErrors.trn) missingFields.push(t('customers.trn'));
    formError(missingFields.length > 0
      ? t('customers.missing_fields_prompt', { fields: missingFields.join(t('common.list_separator')) })
      : t('customers.fill_required_fields'));
    setTimeout(() => {
      // Not a measurement that is only unusual (seen-measure-guard-task.md): those do not stop a save.
      document.querySelector('.ring-danger, [aria-invalid="true"]:not([aria-describedby^="guard-why-"])')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 100);
  };

  return { form, onSubmit, onInvalidSubmit };
}
