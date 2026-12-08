/**
 * «الوصول السريع» (seen-quick-start-and-no-scroll-order-task.md, phase 1):
 * the screen the shop opens on. A greeting, a search by order number or
 * customer's mobile, and the day's tools as tiles, «طلب جديد» the largest.
 * It is not a tab and not inside «الرئيسية»: the sidebar's button and the
 * logo come back to it from any page. The whole of it fits the window: the
 * tiles share the height that is left, and nothing scrolls.
 *
 * The digits 1 to 5 open a tool here only, and only while no box is being
 * typed in (question 6): the till's barcode reader types digits.
 */
import ShiftIndicator from '../shift/ShiftIndicator';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase/client';
import { readTenantRow } from '../../lib/tenantRow';
import { localeOf, useDirection } from '../../lib/direction';
import { cn } from '../../lib/utils';
import { useStaff } from '../../contexts/StaffContext';
import { useConfirm } from '../../contexts/ConfirmContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useOpenOrderReadings } from '../home/openOrderReadings';
import { newOrderPath } from '../orders/newOrderPath';
import QuickAddCustomerModal from '../orders/form/QuickAddCustomerModal';
import PageSkeleton from '../PageSkeleton';
import { useQuickTools, type QuickTool } from './quickTools';

/** A mobile number as it is typed: 05…, 5…, 9665… or +9665…, spaces and dashes aside. */
export function looksLikeMobile(text: string): boolean {
  return /^(\+?966|0)?5\d{7,8}$/.test(text.replace(/[\s-]/g, ''));
}

/** Where a search goes: a mobile number to the customers, anything else to the orders. */
export function searchTarget(text: string): string | null {
  const q = text.trim();
  if (!q) return null;
  return `${looksLikeMobile(q) ? '/customers' : '/orders'}?q=${encodeURIComponent(q.replace(/^#/, ''))}`;
}

/** The orders ready to hand over now: a count only, by the rows the person may read. */
function useReadyCount(tenantId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['start_ready_count', tenantId],
    enabled: enabled && !!tenantId,
    staleTime: 30_000,
    queryFn: async () => {
      const { count, error } = await supabase.from('orders').select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId).eq('status', 'ready').or('is_test.is.null,is_test.eq.false');
      if (error) throw error;
      return count ?? 0;
    },
  });
}

// Wide: a window of 900px or more whose content has room for three columns (beside an open assistant it may not).
// Under it, the phone's and the iPad's arrangement: two columns, «طلب جديد» a row across them.
// No cell is left empty (seen-home-order-login-polish-task.md, phase 1): wide, «طلب جديد» is a column of its own,
// as tall as all the rows, the others in two columns beside it; an odd last one takes the two columns, wide and narrow.
const TILE = 'group relative flex min-h-0 min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-3xl! border-[1.5px] p-3 min-[900px]:main-640:p-5 [@media(max-height:680px)]:min-[900px]:main-640:p-3.5 text-start transition duration-150 motion-reduce:transition-none motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-[0.98] hover:shadow-lg';
const KEY = 'absolute top-3 end-3 hidden min-[900px]:main-640:grid min-w-7 h-7 place-items-center rounded-lg border px-1 text-sm font-semibold';
// The number a tile carries: in its corner on a phone (the digit's place on a computer), under its line on a computer; a short phone has no room for it.
const LIVE = 'absolute top-3 end-3 min-[900px]:main-640:static min-[900px]:main-640:mt-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-sm font-semibold [@media(max-height:700px)_and_(max-width:899px)]:hidden';

export default function QuickStart({ tenantId }: { tenantId: string }) {
  const { t, i18n } = useTranslation();
  const { dir } = useDirection();
  const navigate = useNavigate();
  const { confirm } = useConfirm();
  const { currentStaff } = useStaff();
  const { hasPermission } = usePermissions(currentStaff ?? null);
  const { tools, canOrder, settled, opensOnStart } = useQuickTools();
  const [query, setQuery] = useState('');
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [shop, setShop] = useState('');

  useEffect(() => {
    let live = true;
    if (tenantId) void readTenantRow(tenantId).then(({ data }) => { if (live && data?.name) setShop(data.name); }).catch(() => {});
    return () => { live = false; };
  }, [tenantId]);

  const wants = (live: QuickTool['live']) => tools.some((tool) => tool.live === live);
  const ready = useReadyCount(tenantId, settled && wants('ready'));
  // The late orders are «الرئيسية»'s own reading: one definition, for whoever may read it.
  const readings = useOpenOrderReadings(settled && wants('late') && hasPermission('dashboard.orders') ? tenantId : '');
  const numbers: Record<'ready' | 'late', number | undefined> = { ready: ready.data, late: readings.data?.raw.late.ids.length };

  const press = (tool: QuickTool) => { if (tool.to) navigate(tool.to); else setAddingCustomer(true); };
  const pressRef = React.useRef(press);
  pressRef.current = press;
  const shortcuts = useMemo(() => tools.slice(0, 5), [tools]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const at = document.activeElement;
      if (at instanceof HTMLElement && (at.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(at.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      const tool = /^[1-5]$/.test(e.key) ? shortcuts[Number(e.key) - 1] : undefined;
      if (!tool) return;
      e.preventDefault();
      pressRef.current(tool);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcuts]);

  if (!settled) return <PageSkeleton />;
  // Someone whose first page is elsewhere (the tailor, the accountant, one tool or none) has no such screen.
  if (!opensOnStart) return <Navigate to="/" replace />;

  const now = new Date();
  const name = (currentStaff?.name || '').trim().split(/\s+/)[0];
  const greeting = t(now.getHours() < 12 ? 'start.good_morning' : 'start.good_evening');
  const date = now.toLocaleDateString(localeOf(i18n.language), { weekday: 'long', day: 'numeric', month: 'long' });
  const Forward = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const lead = tools[0]?.key === 'new_order';
  const rest = tools.length - (lead ? 1 : 0);
  // Without «طلب جديد»: three columns when they fill every row, else two.
  const columns = lead || rest % 3 !== 0 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(rest / columns));
  const odd = rest % 2 === 1;

  return (
    <section aria-labelledby="quick-start-title" data-testid="quick-start" dir={dir} className="mx-auto flex min-h-0 w-full max-w-[1080px] flex-1 flex-col gap-3 min-[900px]:main-640:gap-4">
      <div className="flex min-w-0 flex-col justify-between gap-2.5 min-[900px]:main-640:flex-row min-[900px]:main-640:items-end min-[900px]:main-640:gap-4">
        <div className="min-w-0">
          <h2 id="quick-start-title" className="break-words text-2xl font-black leading-tight text-content min-[900px]:main-640:text-3xl">{name ? t('start.greeting', { greeting, name }) : greeting}</h2>
          {/* The shift beside the date (phase 2 of the POS task): its press area is 44px, its line stays the date's height. */}
          <div className="flex flex-wrap items-center gap-x-3 [@media(max-height:700px)_and_(max-width:899px)]:hidden">
            <p className="text-sm text-content-muted">{[shop, date].filter(Boolean).join(' · ')}</p>
            <ShiftIndicator tenantId={tenantId} className="-my-3 border-0 bg-transparent px-0" />
          </div>
        </div>
        <form
          role="search"
          className="min-[900px]:main-640:w-[380px] min-[900px]:main-640:shrink"
          onSubmit={(e) => { e.preventDefault(); const to = searchTarget(query); if (to) navigate(to); }}
        >
          <label className="flex min-h-12 items-center gap-2 rounded-2xl border-[1.5px] border-border bg-surface px-3.5 text-content-muted focus-within:border-brand">
            <Search size={20} aria-hidden="true" className="shrink-0" />
            <span className="sr-only">{t('start.search_label')}</span>
            <input
              type="search"
              inputMode="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('start.search_placeholder')}
              className="min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-content placeholder:text-content-muted focus:outline-none focus:ring-0"
            />
          </label>
        </form>
      </div>

      <nav
        aria-label={t('start.title')}
        // The tiles share the height there is, up to a tile's sensible height: two tools on a tall screen are not two towers.
        data-quick-grid={lead ? 'lead' : columns}
        style={{ '--narrow': `${Math.ceil(rest / 2) * 15 + (lead ? 5 : 0)}rem`, '--wide': `${rows * 23}rem`, '--rows': rows } as React.CSSProperties}
        className={cn(
          'grid max-h-(--narrow) min-h-0 flex-1 auto-rows-fr grid-cols-2 gap-2.5 min-[900px]:main-640:max-h-(--wide) min-[900px]:main-640:grid-rows-[repeat(var(--rows),minmax(0,1fr))] min-[900px]:main-640:gap-3.5',
          lead ? 'min-[900px]:main-640:grid-cols-[minmax(0,1.15fr)_repeat(2,minmax(0,1fr))]' : columns === 3 ? 'min-[900px]:main-640:grid-cols-3' : 'min-[900px]:main-640:grid-cols-2',
          // «طلب جديد» across the two columns is as tall as its line; the tiles under it share the rest.
          lead && 'grid-rows-[auto]',
        )}
      >
        {tools.map((tool, i) => {
          const main = tool.key === 'new_order';
          const number = tool.live ? numbers[tool.live] : undefined;
          const body = (
            <>
              {i < 5 && <span aria-hidden="true" className={cn(KEY, main ? 'border-white/30 bg-white/15 text-white' : 'border-border bg-surface-muted text-content-muted')}>{i + 1}</span>}
              <span className={cn('grid shrink-0 place-items-center rounded-2xl', main ? 'size-11 min-[900px]:main-640:size-16 bg-white/15 text-white' : 'size-11 min-[900px]:main-640:size-13 min-[900px]:main-640:[@container(max-height:150px)]:size-11 bg-brand/10 text-brand [@container(max-height:100px)]:hidden')}>
                <tool.icon size={main ? 30 : 26} aria-hidden="true" />
              </span>
              <span className={cn('min-w-0', main && 'flex-1 min-[900px]:main-640:flex-none')}>
                <b className={cn('block break-words font-black leading-tight', main ? 'text-xl min-[900px]:main-640:text-3xl' : 'text-base min-[900px]:main-640:text-xl')}>{t(`start.tools.${tool.key}.name`)}</b>
                <span className={cn('line-clamp-2 text-sm', main ? 'text-white/85 max-[420px]:hidden' : 'text-content-muted [@container(max-height:140px)]:hidden min-[900px]:main-640:[@container(max-height:176px)]:hidden')}>{t(`start.tools.${tool.key}.hint`)}</span>
                {number !== undefined && number > 0 && (
                  <span data-live={tool.live} className={cn(LIVE, tool.live === 'late' ? 'bg-[var(--seen-warning-bg)] text-warning' : 'bg-[var(--seen-success-bg)] text-success')}>
                    {t(`start.live.${tool.live}`, { count: number })}
                  </span>
                )}
              </span>
              {main && (
                <span className="inline-flex shrink-0 items-center gap-1.5 self-center rounded-full bg-white px-4 py-2 text-base font-black text-brand min-[900px]:main-640:self-start">
                  {t('start.go')}<Forward size={16} aria-hidden="true" />
                </span>
              )}
            </>
          );
          const className = cn(
            TILE,
            main
              ? 'col-span-2 flex-row items-center justify-start gap-3.5 border-transparent bg-brand bg-linear-160 from-brand to-[color-mix(in_oklab,var(--brand)_78%,black)] text-white min-[900px]:main-640:col-span-1 min-[900px]:main-640:col-start-1 min-[900px]:main-640:[grid-row:1/-1] min-[900px]:main-640:flex-col min-[900px]:main-640:items-stretch min-[900px]:main-640:justify-between'
              // Its own size is the grid's, so it can ask how tall it is: under a banner on a short phone the line goes, the name stays whole.
              : 'border-border bg-surface text-content hover:border-brand/40 [container-type:size]',
            // The last of an odd number has no neighbour: it takes its row (in three full columns it has two).
            !main && odd && i === tools.length - 1 && (columns === 3 ? 'col-span-2 min-[900px]:main-640:col-span-1' : 'col-span-2'),
          );
          const wide = !main && odd && i === tools.length - 1;
          const shortcut = i < 5 ? String(i + 1) : undefined;
          return tool.to
            ? <Link key={tool.key} to={tool.to} data-tool={tool.key} data-tile-wide={wide ? '' : undefined} aria-keyshortcuts={shortcut} className={className}>{body}</Link>
            : <button key={tool.key} type="button" data-tool={tool.key} data-tile-wide={wide ? '' : undefined} aria-keyshortcuts={shortcut} onClick={() => press(tool)} className={className}>{body}</button>;
        })}
      </nav>

      <p className="hidden text-center text-sm text-content-muted min-[900px]:main-640:block">{t('start.tip')}</p>

      {addingCustomer && (
        <QuickAddCustomerModal
          tenantId={tenantId}
          forOrder={false}
          onClose={() => setAddingCustomer(false)}
          onAdded={async (customer) => {
            setAddingCustomer(false);
            if (!canOrder) return;
            const yes = await confirm({ description: t('home.quick.order_for_customer', { name: customer.name }), confirmLabel: t('home.quick.new_order'), cancelLabel: t('home.quick.not_now') });
            if (yes) navigate(newOrderPath('start', customer.id));
          }}
        />
      )}
    </section>
  );
}
