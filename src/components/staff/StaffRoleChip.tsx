import { useTranslation } from 'react-i18next';
import { roleDisplayName, type NamedRole } from '../../utils/roleName';

/** The role of a staff member, as the staff list shows it. */
export function StaffRoleChip({ roles, roleKey, className }: { roles: NamedRole[]; roleKey: string; className?: string }) {
  const { t } = useTranslation();
  const role = roles.find((r) => r.roleKey === roleKey);
  return <span className={className}>{role ? roleDisplayName(role, t) : roleKey}</span>;
}
