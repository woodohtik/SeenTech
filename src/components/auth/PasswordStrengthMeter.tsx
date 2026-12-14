import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { passwordStrength } from '../../lib/passwordRules';

const COLORS = ['bg-danger', 'bg-warning', 'bg-brand', 'bg-success'];
const LABELS = ['login.strength.weak', 'login.strength.medium', 'login.strength.good', 'login.strength.strong'];

/**
 * The sign-up password meter, the shop owner's and the partner's (moved out of Login.tsx). Closed and silent
 * until something is typed, then it opens and its bars fill (seen-auth-page-polish-task.md).
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  const strength = passwordStrength(password);
  const open = password.length > 0;
  return (
    <div data-open={open ? 'true' : 'false'} aria-hidden={open ? undefined : true}
      className={cn("grid px-1 transition-[grid-template-rows,opacity] duration-300 motion-reduce:transition-none",
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
      <div className="min-h-0 overflow-hidden">
        <div className="pt-2">
          <div className="flex justify-between text-sm font-bold mb-1">
            <span className="text-content-muted uppercase">{t('login.password_strength')}</span>
            <span className={cn("uppercase", strength > 0 ? "text-brand" : "text-content-muted")}>
              {password ? t(LABELS[strength - 1]) : ''}
            </span>
          </div>
          <div className="flex gap-1 h-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex-1 overflow-hidden rounded-full bg-surface-muted">
                <div
                  className={cn(
                    "h-full rounded-full rtl:origin-right ltr:origin-left transition-transform duration-500 motion-reduce:transition-none",
                    strength >= i ? cn(COLORS[strength - 1], "scale-x-100") : "scale-x-0"
                  )}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
