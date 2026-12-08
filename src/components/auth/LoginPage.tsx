import React from 'react';
import Login from '../Login';
import BusinessFooter from '../public/BusinessFooter';
import ConsentBanner from '../public/ConsentBanner';

/**
 * The sign-in and sign-up screen as a visitor sees it: the form, then who is
 * behind Seen with the four policies, and the storage notice
 * (seen-trust-compliance-task.md, phases 1 and 3). The policies open in a new
 * tab, so what was typed in the form stays.
 */
export default function LoginPage() {
  return (
    <>
      <Login />
      <div className="bg-surface-muted pb-24"><BusinessFooter newTab /></div>
      <ConsentBanner />
    </>
  );
}
