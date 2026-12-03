import type { TFunction } from 'i18next';
import { roleDisplayName } from '../../utils/roleName';

/**
 * The role shown after a name in an order's status history (round 4 N3): the
 * built-in role's own name (صاحب العمل، مدير...), the shop's word for a tailor,
 * and «موظف» only for a role it does not know.
 */
export function historyUpdaterRole(role: string | undefined, t: TFunction, tv: (k: string) => string): string {
  if (role === 'tailor') return tv('common.roles.tailor');
  return (role && roleDisplayName({ roleKey: role }, t)) || t('orders.employee');
}
