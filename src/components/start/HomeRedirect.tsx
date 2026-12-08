/**
 * The first page after sign-in, at "/"
 * (seen-quick-start-and-no-scroll-order-task.md, phase 1, question 2):
 * whoever has two tools or more opens on «الوصول السريع»; the tailor on
 * «شغلي»; a cashier with fewer on the till -- or on the orders, in a shop
 * without the selling screen (seen-remove-pos-mens-tailoring-task.md, phase
 * 5); anyone else on «الرئيسية», shown here in place as before. A link to a
 * named page never comes through here.
 */
import React from 'react';
import { Navigate } from 'react-router-dom';
import PageSkeleton from '../PageSkeleton';
import { VerticalConfigProvider } from '../../hooks/useVerticalConfig';
import { START_PATH, useQuickTools } from './quickTools';

export function HomeRedirect({ role, children }: { role: string | null | undefined; children: React.ReactNode }) {
  const { settled, opensOnStart, posLocked } = useQuickTools();
  if (role === 'tailor') return <Navigate to="/my-work" replace />;
  if (!settled) return <PageSkeleton />;
  if (opensOnStart) return <Navigate to={START_PATH} replace />;
  if (role === 'cashier') return <Navigate to={posLocked ? '/orders' : '/sales'} replace />;
  return <>{children}</>;
}

/**
 * The same rule at the app's outer "/", where no shell is drawn yet. The
 * shop's activity is loaded by the shell (Layout's VerticalConfigProvider);
 * outside it the settings stay "loading" for ever, and the rule would wait on
 * a skeleton at "/" (CI run 47847414136). So here it loads them itself --
 * the saved copy first, as the shell does.
 */
export function HomeRedirectOutside({ role, tenantId, children }: { role: string | null | undefined; tenantId: string | null | undefined; children: React.ReactNode }) {
  return (
    <VerticalConfigProvider tenantId={tenantId}>
      <HomeRedirect role={role}>{children}</HomeRedirect>
    </VerticalConfigProvider>
  );
}

export default HomeRedirect;
