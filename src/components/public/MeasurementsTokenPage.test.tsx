// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// seen-measure-pen-task.md, phase 0: /measurements/:token is still the customer's link for every
// token; only «pen-samples» is the samples page, and in production not even that.
vi.mock('./CustomerMeasurementsForm', () => ({ default: ({ token }: { token: string }) => <p>customer form {token}</p> }));
vi.mock('../measurements/pen/PenSamplesPage', () => ({ default: () => <p>pen samples</p> }));

afterEach(cleanup);

it('a customer\'s token opens the customer\'s form, as before', async () => {
  const { default: MeasurementsTokenPage } = await import('./MeasurementsTokenPage');
  render(<MeasurementsTokenPage token="a1b2c3" />);
  expect(screen.getByText('customer form a1b2c3')).toBeTruthy();
});

it('«pen-samples» on staging opens the samples page', async () => {
  vi.resetModules();
  vi.stubGlobal('__SENTRY_ENVIRONMENT__', 'staging');
  try {
    const { default: MeasurementsTokenPage } = await import('./MeasurementsTokenPage');
    render(<React.Suspense fallback={null}><MeasurementsTokenPage token="pen-samples" /></React.Suspense>);
    expect(await screen.findByText('pen samples')).toBeTruthy();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('with no environment known it is production: «pen-samples» is a customer token like any other', async () => {
  vi.resetModules();
  const { default: MeasurementsTokenPage } = await import('./MeasurementsTokenPage');
  render(<MeasurementsTokenPage token="pen-samples" />);
  expect(screen.getByText('customer form pen-samples')).toBeTruthy();
});
