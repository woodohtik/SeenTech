import { cn } from '../lib/utils';
import { PriceDisplay } from './PriceDisplay';

/**
 * An amount added to or taken from the drawer (round 4 N8): the sign stays
 * before the number in a left-to-right run, and a zero carries no sign
 * («360.00+» and «-0.00» before).
 */
export function SignedAmount({ amount, sign, className }: { amount: number; sign: '+' | '-'; className?: string }) {
  const zero = !(Math.abs(Number(amount) || 0) > 0.004);
  return (
    <span dir="ltr" className={cn('inline-flex items-center gap-0.5', zero ? 'text-content-muted' : sign === '+' ? 'text-success' : 'text-danger', className)}>
      {!zero && sign}<PriceDisplay amount={Math.abs(Number(amount) || 0)} />
    </span>
  );
}
