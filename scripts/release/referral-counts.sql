-- seen-referral-program-fix-unify-task.md, phase 0: how many referrals has
-- each program recorded since it opened? Read-only, counts only (no names,
-- emails or phones). Few or none supports finding ح1 (the landing page's
-- buttons dropped ?ref=).
select 'shop referrals' as program, status, count(*) as n, min(created_at)::date as first, max(created_at)::date as last
  from public.referrals group by status
union all
select 'partner referrals', status, count(*), min(created_at)::date, max(created_at)::date
  from public.partner_referrals group by status
union all
select 'shop wallets with a balance', null, count(*), null, null from public.referral_wallets where balance > 0
union all
select 'partner wallets with a balance', null, count(*), null, null from public.partner_wallets where balance > 0
order by 1, 2;
