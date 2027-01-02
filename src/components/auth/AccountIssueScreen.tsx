import React from 'react';
import { useTranslation } from 'react-i18next';
import { useDirection } from '../../lib/direction';
import { StateActions, StateButton, StatePill, StateText, StateTitle } from '../state/StateParts';
import StateScreen from '../state/StateScreen';
import type { AccountIssueVariant } from './accountIssueVariant';

export { accountIssueVariant } from './accountIssueVariant';

/**
 * Every "authenticated but can't route you anywhere" case used to funnel
 * into a silent sign-out (StaleAccountRedirect, now removed): the user saw
 * a spinner, then landed back on /login with zero explanation. That made a
 * transient network blip indistinguishable from "your account is broken"
 * and a broken registration indistinguishable from "login doesn't work".
 * This always shows *something* concrete instead, with a retry path that
 * costs nothing when the cause was transient. Drawn as a state screen
 * (seen-state-screens-task.md): a shop with no name on its sign yet.
 */
export default function AccountIssueScreen({ variant, email, detail, onRetry, onLogout }: {
  variant: AccountIssueVariant;
  email: string | null | undefined;
  detail?: string | null;
  onRetry: () => void;
  onLogout: () => void;
}) {
  const { t } = useTranslation();
  const { dir } = useDirection();
  const copy = {
    no_profile: { title: t('login.incomplete_account_title'), desc: t('login.incomplete_account_desc'), pill: t('login.issue.no_profile') },
    not_approved: { title: t('login.account_not_approved_title'), desc: t('login.account_not_approved_desc'), pill: t('login.issue.not_approved') },
    error: { title: t('login.account_check_failed_title'), desc: t('login.account_check_failed_desc'), pill: t('login.issue.error') },
    legacy_admin: { title: t('login.legacy_admin_title'), desc: t('login.legacy_admin_desc'), pill: t('login.issue.legacy_admin') },
    setup_done_no_shop: { title: t('login.setup_done_no_shop_title'), desc: t('login.setup_done_no_shop_desc'), pill: t('login.issue.setup_done_no_shop') },
  }[variant];
  return (
    <StateScreen scene={variant === 'error' ? 'offline' : 'account'} account={{ email, onLogout, logoutLabel: t('common.logout_from_account') }} dir={dir === 'ltr' ? 'ltr' : 'rtl'}>
      <StatePill tone={variant === 'error' ? 'off' : 'wait'}>{copy.pill}</StatePill>
      <StateTitle>{copy.title}</StateTitle>
      <StateText>{copy.desc}</StateText>
      {detail && <StateText dir="ltr" className="m-0 font-mono text-base text-content-muted break-all">{detail}</StateText>}
      <StateActions>
        <StateButton main onClick={onRetry}>{t('common.retry')}</StateButton>
        <StateButton onClick={onLogout}>{t('common.logout_from_account')}</StateButton>
      </StateActions>
    </StateScreen>
  );
}
