import React from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { passwordStrength } from '../../lib/passwordRules';

const COLORS = ['bg-danger', 'bg-warning', 'bg-brand', 'bg-success'];
const LABELS = ['login.strength.weak', 'login.strength.medium', 'login.strength.good', 'login.strength.strong'];

/** The sign-up password meter, the shop owner's and the partner's (moved out of Login.tsx). */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  const strength = passwordStrength(password);
  return (
    <div className="px-1 pt-2">
      <div className="flex justify-between text-sm font-bold mb-1">
        <span className="text-content-muted uppercase">{t('login.password_strength')}</span>
        <span className={cn("uppercase", strength > 0 ? "text-brand" : "text-content-muted")}>
          {password ? t(LABELS[strength - 1]) : ''}
        </span>
      </div>
      <div className="flex gap-1 h-1">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={cn(
              "flex-1 rounded-full transition-all duration-500",
              strength >= i ? COLORS[strength - 1] : "bg-surface-muted"
            )}
          />
        ))}
      </div>
    </div>
  );
}
