/**
 * The customer's measurements link (moved as it was from Customers.tsx, for
 * the list's menu and the customer page): send it over WhatsApp, or stop it.
 *
 * The public /measurements/:token link is server-issued and unguessable (see
 * docs/superpowers/specs/2026-11-08-customer-measurements-public-form-design.md).
 * P4 (OPERATIONS-16 / SECURITY-10): every send is a fresh 7-day link (the
 * previous one stops working).
 */
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase/client';
import { useToast } from '../../contexts/ToastContext';
import { openWhatsApp, whatsappMessage } from '../../utils/whatsapp';
import type { Customer } from '../../types';

export function useMeasurementsLink() {
  const { t } = useTranslation();
  const { handleError, success } = useToast();

  const send = async (customer: Customer) => {
    if (!customer.phone) return;
    const { data: link, error: linkError } = await supabase.rpc('issue_measurements_link', { p_customer_id: customer.id });
    if (linkError || !link?.token) {
      handleError(linkError as any, t('customers.measurements_link_failed'));
      return;
    }
    // The shop's "measurements link" template (seen-whatsapp-templates-task.md).
    const message = whatsappMessage('measurements_link', { customerName: customer.name, measurementsToken: link.token });
    openWhatsApp({ phone: customer.phone, message, kind: 'customer' });
  };

  const revoke = async (customerId: string) => {
    const { error: revokeError } = await supabase.rpc('revoke_measurements_link', { p_customer_id: customerId });
    if (revokeError) handleError(revokeError as any, t('customers.measurements_link_failed'));
    else success(t('customers.measurements_link_revoked'));
  };

  return { send, revoke };
}
