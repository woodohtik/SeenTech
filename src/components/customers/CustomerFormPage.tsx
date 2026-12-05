/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 1: the customer
 * page's route.
 *
 *   /customers/new          «إضافة عميل جديد»
 *   /customers/:id/edit     «تعديل بيانات العميل» -- the customer from the list
 *                           already read, or from the database (a link opened
 *                           anew); one not found: a message, and the list
 *
 * Back (its button, «إلغاء», Esc) and after a save: where the staff member
 * came from, or the customers list.
 */
import React, { useCallback, useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import PageSkeleton from '../PageSkeleton';
import CustomerForm from './CustomerForm';
import { customerFromRow } from './customerFormData';
import type { Customer } from '../../types';

export default function CustomerFormPage({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { error: toastError } = useToast();

  const listed = id ? queryClient.getQueryData<Customer[]>(['customers', tenantId])?.find((c) => c.id === id) : undefined;
  const query = useQuery({
    queryKey: ['customer', tenantId, id],
    queryFn: async () => {
      const { data, error } = await supabase.from('customers').select('*').eq('tenant_id', tenantId).eq('id', id!).maybeSingle();
      if (error) throw error;
      return data ? customerFromRow(data) : null;
    },
    enabled: !!id && !!tenantId && !listed,
  });
  const customer = id ? (listed ?? query.data ?? null) : null;

  const onBack = useCallback(() => {
    // Opened from a page of the app: back to it; opened by a link: the customers list.
    if (location.key !== 'default') navigate(-1);
    else navigate('/customers', { replace: true });
  }, [navigate, location.key]);

  const missing = !!id && !listed && (query.isError || (query.isSuccess && !query.data));
  useEffect(() => {
    if (!missing) return;
    toastError(t('customers.not_found'));
    navigate('/customers', { replace: true });
  }, [missing, navigate, t, toastError]);

  if (id && !customer) return <PageSkeleton />;
  return <CustomerForm key={customer?.id ?? 'new'} tenantId={tenantId} customer={customer} onBack={onBack} />;
}
