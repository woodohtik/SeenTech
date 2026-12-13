/**
 * The tailor's orders page (seen-role-readings-gaps-task.md, Q4): «طلباتي» --
 * the orders given to them (assigned_tailor_id), and no list of the rest.
 * A role built on the tailor is saved as staff.role 'tailor'
 * (staff/isTailorRole.ts), so the role alone tells.
 */

/** The tailor's id when the list is theirs only; null for everyone else. */
export function ownOrdersOf(staff: { id?: string | null; role?: string | null } | null | undefined): string | null {
  return staff?.role === 'tailor' && staff.id ? staff.id : null;
}

/** Only the orders given to that tailor; every order when no tailor is given. */
export function onlyOwnOrders<T extends { assigned_tailor_id?: string | null; assignedTailorId?: string | null }>(orders: T[], tailorId: string | null): T[] {
  if (!tailorId) return orders;
  return orders.filter((o) => (o.assignedTailorId ?? o.assigned_tailor_id) === tailorId);
}
