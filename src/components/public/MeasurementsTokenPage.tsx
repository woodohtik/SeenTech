import React from 'react';
import CustomerMeasurementsForm from './CustomerMeasurementsForm';

// /measurements/:token is the customer's own measurements link. One address under it is not a
// token: /measurements/pen-samples, the page where the pen's handwriting samples are written
// (seen-measure-pen-task.md, phase 0) -- on staging and in development only, never in production.
// It sits here so no new address part (and no new rewrite in vercel.json) is needed for it.
export const PEN_SAMPLES_TOKEN = 'pen-samples';

declare const __SENTRY_ENVIRONMENT__: string | undefined;

const PenSamplesPage = React.lazy(() => import('../measurements/pen/PenSamplesPage'));

/** The build's environment (vite.config.ts): production, staging or development. */
export const penSamplesOpen = (environment: string): boolean => environment !== 'production';

const ENVIRONMENT = typeof __SENTRY_ENVIRONMENT__ !== 'undefined' && __SENTRY_ENVIRONMENT__ ? __SENTRY_ENVIRONMENT__ : 'production';

export default function MeasurementsTokenPage({ token }: { token: string }) {
  if (token === PEN_SAMPLES_TOKEN && penSamplesOpen(ENVIRONMENT)) return <PenSamplesPage />;
  return <CustomerMeasurementsForm token={token} />;
}
