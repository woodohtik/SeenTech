import React from 'react';
import Login from '../Login';
import BusinessFooter from '../public/BusinessFooter';
import ConsentBanner from '../public/ConsentBanner';

/**
 * The sign-in and sign-up screen as a visitor sees it: the form, then one line
 * of links -- the privacy policy, the terms and «إعدادات الكوكيز» -- and the
 * storage notice (seen-trust-compliance-task.md, phase 3). The business's
 * details are on the landing page and under the policies, not here
 * (seen-home-order-login-polish-task.md, phase 6). The policies open in a new
 * tab, so what was typed in the form stays.
 */
export default function LoginPage() {
  return (
    <>
      {/* The links are the form column's last line, not a grey band of their own under the page, and the room
          kept under them is the notice's real height only while it shows (seen-auth-page-polish-task.md). */}
      <Login footer={<BusinessFooter compact newTab />} />
      <ConsentBanner />
    </>
  );
}
