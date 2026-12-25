import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { supabase } from '../../../lib/supabase/client';
import { getFriendlyErrorMessage } from '../../../lib/appErrors';
import { customerSchema } from '../../../lib/validations';
import { Customer } from '../../../types';
import { useToast } from '../../../contexts/ToastContext';
import { formatSaudiPhone } from '../../../utils/phoneUtils';
import { NEW_CUSTOMER_STYLE } from '../../../utils/newCustomerDefaults';
import { withStylePrefsKept } from '../../../utils/customerStylePrefs';
import { celebrate } from '../../celebrate/celebrate';

/** A customer already on the mobile typed (the inline «عميل جديد»): offered to choose instead. */
export interface TakenCustomer { id: string; name: string; phone: string; companyName: string | null; measurements: Record<string, any> | null }

/** The mobile as saved («+966…») and as an old row may hold it («05…»). */
export function phoneForms(typed: string): string[] {
  const saved = formatSaudiPhone(typed);
  return saved.startsWith('+966') ? [saved, `0${saved.slice(4)}`] : [saved];
}

/**
 * «عميل جديد» on the way to an order: its form, its checks and its save, one for the short window
 * (QuickAddCustomerModal: «الوصول السريع») and for the order page's own box (InlineNewCustomer,
 * seen-order-inline-customer-task.md, item 1). The name and the mobile are enough; an organisation
 * adds its name, tax number and address. Saved as the customers page saves (customerSchema, one insert).
 *
 * `inline`: what is wrong is said under its field only (no toast), the organisation is one when any
 * of its fields is filled, and a mobile another customer has stops the save and names them (`taken`).
 */
export function useQuickCustomer({ tenantId, initialName = '', initialPhone = '', onAdded, inline = false }: {
  tenantId: string;
  initialName?: string;
  initialPhone?: string;
  onAdded: (customer: Customer) => void;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const { error: toastError, formError, success: toastSuccess } = useToast();
  const [taken, setTaken] = useState<TakenCustomer | null>(null);
  const form = useForm({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      name: initialName, phone: initialPhone, email: '', companyName: '', trn: '', notes: '',
      isTest: false, isB2B: false, address: '', city: '',
      measurements: { ...NEW_CUSTOMER_STYLE }, // M11: no style chosen until someone presses one
      styles: { neckShape: 'round', sleeveStyle: 'normal', pocketType: 'none' },
    } as any,
  });

  const onInvalid = (errs: any) => {
    if (inline) return; // said under each field, in the box
    const missing: string[] = [];
    if (errs.name) missing.push(t('orders.quick_customer.name'));
    if (errs.phone) missing.push(t('orders.quick_customer.phone'));
    if (errs.trn) missing.push(t('orders.quick_customer.trn'));
    formError(missing.length > 0
      ? t('orders.complete_customer_fields', { fields: missing.join(t('common.list_separator')) })
      : t('orders.customer_name_phone_invalid'));
  };

  /** Someone else on this mobile (inline only); a failed look does not stop the save. */
  const sameMobile = async (typed: string): Promise<TakenCustomer | null> => {
    const { data, error } = await supabase.from('customers').select('id, name, phone, company_name, measurements')
      .eq('tenant_id', tenantId).in('phone', phoneForms(typed)).limit(1);
    const row = !error && Array.isArray(data) ? data[0] : null;
    return row ? { id: row.id, name: row.name, phone: row.phone, companyName: row.company_name ?? null, measurements: row.measurements ?? null } : null;
  };

  const onSubmit = async (data: any) => {
    setTaken(null);
    // An organisation: ticked in the window; any of its fields filled in the box. Not one: none of them saved.
    const isOrg = inline ? !!(data.companyName || data.trn || data.address) : !!data.isB2B;
    const org = isOrg ? { companyName: data.companyName, trn: data.trn, address: data.address } : { companyName: '', trn: '', address: '' };
    const customerData: any = {
      name: data.name,
      phone: formatSaudiPhone(data.phone),
      email: null,
      notes: data.notes || null,
      measurements: withStylePrefsKept(data.measurements, undefined),
      // Address data lives inside styles, as the customers screen stores it.
      styles: { ...(data.styles || {}), address: org.address || '', city: '' },
      company_name: org.companyName ? org.companyName : null,
      vat_number: org.trn ? org.trn : null,
      tenant_id: tenantId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      is_test: !!data.isTest,
    };
    try {
      if (inline) {
        const same = await sameMobile(data.phone).catch(() => null);
        if (same) { setTaken(same); return; }
      }
      const { data: row, error } = await supabase.from('customers').insert(customerData).select().single();
      if (error) throw error;
      void celebrate('first_customer'); // «مبروك» the shop's first time (seen-first-time-celebrations-task.md)
      toastSuccess(t('orders.customer_added_success'));
      onAdded({
        ...row,
        companyName: row.company_name,
        trn: row.vat_number,
        isTest: row.is_test,
        isB2B: !!row.company_name,
        createdAt: row.created_at,
        tenantId: row.tenant_id,
      } as unknown as Customer);
    } catch (error: any) {
      console.error(error);
      toastError(error ? getFriendlyErrorMessage(error) : t('orders.customer_add_failed'));
    }
  };

  return {
    ...form,
    /** Checks, then saves (or says what is wrong). */
    save: form.handleSubmit(onSubmit, onInvalid),
    taken,
    clearTaken: () => setTaken(null),
  };
}
