import i18n from 'i18next';
import type { SceneName } from '../sceneStates';

/** The plaque's words, from the small language file the app starts with: they are there when nothing else is. */
export const plaqueText = (s: SceneName): string => {
  switch (s) {
    case 'locked': case 'staff': return i18n.t('errors.state.plaque_locked');
    case 'checking': return i18n.t('errors.state.plaque_checking');
    case 'paid': return i18n.t('errors.state.plaque_paid');
    case 'not_done': return i18n.t('errors.state.plaque_not_done');
    case 'held': return i18n.t('errors.state.plaque_held');
    case 'refunded': return i18n.t('errors.state.plaque_refunded');
    case 'account': return i18n.t('errors.state.plaque_account');
    case 'updating': return i18n.t('errors.state.plaque_updating');
    case 'offline': return i18n.t('errors.state.plaque_offline');
    default: return i18n.t('errors.state.plaque_error');
  }
};
