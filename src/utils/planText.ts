import type { TFunction } from 'i18next';

/**
 * The plans' names and features are stored in Arabic (table `plans`). The
 * texts the platform shipped are shown in the reader's language; a text the
 * platform wrote since is shown as stored.
 * (seen-live-audit-round3-2026-12-03-task.md N4, founder question 4)
 */
const SHIPPED_NAMES: Record<string, string> = {
  'الباقة المجانية': 'free',
  'الخطة الأساسية': 'basic',
  'الباقة الأساسية': 'basic',
};

const SHIPPED_FEATURES: Record<string, string> = {
  'تجربة 14 يوم': 'trial_14_days',
  'عدد لا محدود من الفواتير': 'unlimited_invoices',
  'بدون ربط بطاقة': 'no_card',
  'إدارة العملاء': 'customers',
  'إدارة الطلبات': 'orders',
  'دعم فني': 'support',
};

/** Which of the shipped plans a stored name is: the invoice writes it in two languages. */
export const shippedPlanKey = (name: string | null | undefined) => SHIPPED_NAMES[(name || '').trim()] as 'free' | 'basic' | undefined;

export function planNameText(name: string | null | undefined, t: TFunction): string {
  const n = (name || '').trim();
  const key = SHIPPED_NAMES[n];
  return key ? t(`billing.shipped_plan_names.${key}`, n) : n;
}

export function planFeatureText(feature: string, t: TFunction): string {
  const key = SHIPPED_FEATURES[feature.trim()];
  return key ? t(`billing.shipped_plan_features.${key}`, feature) : feature;
}
