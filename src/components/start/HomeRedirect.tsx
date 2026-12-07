/**
 * The first page after sign-in, at "/"
 * (seen-quick-start-and-no-scroll-order-task.md, phase 1, question 2):
 * whoever has two tools or more opens on «الوصول السريع»; the tailor on
 * «شغلي»; a cashier with fewer on the till; anyone else on «الرئيسية», shown
 * here in place as before. A link to a named page never comes through here.
 */
import React from 'react';
import { Navigate } from 'react-router-dom';
import PageSkeleton from '../PageSkeleton';
import { START_PATH, useQuickTools } from './quickTools';

export function HomeRedirect({ role, children }: { role: string | null | undefined; children: React.ReactNode }) {
  const { settled, opensOnStart } = useQuickTools();
  if (role === 'tailor') return <Navigate to="/my-work" replace />;
  if (!settled) return <PageSkeleton />;
  if (opensOnStart) return <Navigate to={START_PATH} replace />;
  if (role === 'cashier') return <Navigate to="/sales" replace />;
  return <>{children}</>;
}

export default HomeRedirect;
