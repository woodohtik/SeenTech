import React from 'react';
import { useParams } from 'react-router-dom';
import PageSkeleton from '../PageSkeleton';

/**
 * The pages opened outside the shop's app (moved from App.tsx unchanged: it is at its cap): the customer's links,
 * by their token, and the payment's result (seen-moyasar-payments-task.md).
 */
const OrderTracking = React.lazy(() => import('./OrderTracking'));
const MeasurementsTokenPage = React.lazy(() => import('./MeasurementsTokenPage'));
// The customer's quote link (seen-open-verticals-task.md, shared item 3) — /q/:token
const PublicQuote = React.lazy(() => import('./PublicQuote'));
// The design approval link (seen-open-verticals-task.md, wave 3) — /d/:token
const PublicDesign = React.lazy(() => import('./PublicDesign'));
const BillingResultPage = React.lazy(() => import('../billing/BillingResultPage'));

const tokenRoute = (Page: React.ComponentType<{ token: string }>) => function TokenRoute() {
  const { token } = useParams();
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <Page token={token || ''} />
    </React.Suspense>
  );
};

export const DesignRoute = tokenRoute(PublicDesign);
export const QuoteRoute = tokenRoute(PublicQuote);
// صفحة تتبّع الطلب العامة للعميل النهائي (بلا مصادقة) — /track/:token
export const TrackRoute = tokenRoute(OrderTracking);
// فورم مقاسات العميل العام (بلا مصادقة) — /measurements/:token
export const MeasurementsRoute = tokenRoute(MeasurementsTokenPage);

export const BillingResultRoute = () => <React.Suspense fallback={<PageSkeleton />}><BillingResultPage /></React.Suspense>;
