import { mkdirSync, writeFileSync } from 'node:fs';
import { customerPage } from './customerPageGuard';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './helpers';
import { db } from './db';
import { CUSTOMER, SHOP } from './fixtures';

/**
 * The layout guard (seen-ui-responsive-alignment-audit-task.md, phase 0):
 * every screen and form at 360 / 390 / 820 / 1024 / 1280 / 1440, measured
 * in the test shop (no real data). Run with GOLDEN_LAYOUT=1; it writes
 * golden-layout/report.json (+ a screenshot per screen) and, with
 * GOLDEN_LAYOUT_STRICT=1, fails on any "fail" finding -- strict once phases
 * 1-2 of the task are green.
 *
 * Fails: page wider than the window; two fields in one row whose tops differ
 * by > 2px (appendix A); a field not 48px tall; an open dialog without
 * role=dialog + aria-modal or with focus outside it; a button in an open
 * dialog covered by another fixed element; a tap target under 24px.
 * Warns: tap targets under 44px (at <= 1024), cut-off text.
 */
test.skip(!process.env.GOLDEN_LAYOUT, 'layout guard only with GOLDEN_LAYOUT=1');

const OUT = 'golden-layout';
const WIDTHS = [360, 390, 820, 1024, 1280, 1440] as const;
const HEIGHT: Record<number, number> = { 360: 740, 390: 844, 820: 1180, 1024: 768, 1280: 800, 1440: 900 };

type Finding = { width: number; screen: string; level: 'fail' | 'warn'; check: string; detail: string };
const findings: Finding[] = [];

type Screen = { name: string; url: string; open?: (p: Page) => Promise<unknown>; checks?: () => Promise<Array<{ level: 'fail' | 'warn'; check: string; detail: string }>> };
// seen-order-page-no-scroll-task.md: «إنشاء طلب جديد» is a page -- with a customer and two
// pieces, and its own checks (orderPage below).
const ORDER_URL = `/orders/new?from=orders&customerId=${CUSTOMER.id}`;
const ORDER_PAGE: Screen = {
  name: 'orders-new', url: ORDER_URL,
  open: (p) => p.getByRole('button', { name: 'تفصيل جديد' }).first().click(),
  checks: orderPage,
};
// seen-order-one-page-customer-task.md: «طلب جديد» with no customer is the order itself, its
// customer field's list open over it -- and the page still does not scroll; «عميل جديد» in the
// customer's own box (seen-order-inline-customer-task.md, no window) with «مؤسسة؟»'s fields open under it; a piece's preferences.
const ORDER_PICK: Screen = { name: 'orders-new-empty', url: '/orders/new?from=orders', checks: orderPage };
const QUICK_CUSTOMER: Screen = {
  name: 'orders-new-customer-org', url: '/orders/new?from=orders',
  open: async (p) => { await p.getByRole('combobox', { name: 'العميل' }).click(); await p.getByRole('option', { name: 'عميل جديد', exact: true }).click(); await p.getByRole('button', { name: 'مؤسسة؟' }).click(); },
};
/** The preferences' tab, where the page has tabs. */
const openPrefs = async (p: Page) => {
  const tab = p.locator('[data-order-tabs] [data-tab="prefs"], [data-order-measure] [data-measure-tabs] [data-tab="figure"]');
  if (await tab.count()) await tab.first().click();
};
const ORDER_PIECE: Screen = {
  name: 'orders-new-piece', url: ORDER_URL, checks: orderPage,
  // seen-order-measure-inline-task.md: a piece's preferences are on the order's page, a tab of it under 900px.
  open: async (p) => { await p.locator('[data-order-piece-card]').first().waitFor(); await openPrefs(p); },
};

// seen-customer-page-no-scroll-task.md: «إضافة عميل» is a page the window's height -- the
// measurements and the preferences beside each other, tabs under 900px; nothing scrolls.
// From 900px the page opens on «رسومي», its preferences around the thobe (seen-order-inline-customer-task.md, item 4); the
// guard's columns and fold are «بيانات ورسم»'s, its preferences' box beside the measurements («رسومي» is modal-customer-figure).
const CUSTOMER_PAGE: Screen = {
  name: 'customers-new', url: '/customers/new', checks: customerPage,
  open: async (p) => { if (p.viewportSize()!.width >= 900) await p.locator('[data-customer-form] [data-measure-views]').getByRole('tab', { name: /^بيانات ورسم/ }).click(); },
};
/** Under 900px the customer page's parts are tabs: open one (nothing to do from 900px). */
const customerTab = async (p: Page, key: 'measures' | 'figure') => {
  const tab = p.locator(`[data-customer-form] [data-measure-tabs] [data-tab="${key}"]`);
  if (await tab.count()) await tab.click();
};

// seen-thobe-tap-style-prefs-task.md, phase 6 (7 December): the thobe's neck pressed -- its window open, on the order line and on
// the customer page; and the customer page after a choice (the cards beside the thobe, or the line under it).
const ORDER_PART: Screen = {
  name: 'orders-new-neck', url: ORDER_URL,
  open: async (p) => {
    await p.locator('[data-order-piece-card]').first().waitFor();
    await openPrefs(p);
    await p.locator('[data-zone="neck"]').first().dispatchEvent('click');
  },
};
const CUSTOMER_PART: Screen = {
  name: 'customers-new-neck', url: '/customers/new',
  open: async (p) => {
    await customerTab(p, 'figure');
    await p.locator('[data-zone="neck"]').first().dispatchEvent('click');
  },
};
const CUSTOMER_CHOSEN: Screen = {
  name: 'customers-new-chosen', url: '/customers/new',
  open: async (p) => {
    await customerTab(p, 'measures');
    await p.getByRole('tab', { name: 'رسومي' }).first().click();
    await customerTab(p, 'figure');
    await p.locator('[data-zone="neck"]').first().dispatchEvent('click');
    const win = p.getByRole('dialog', { name: 'تفضيلات الرقبة' });
    await win.getByRole('button', { name: 'قلاب', exact: true }).click();
    await win.getByRole('button', { name: 'تم', exact: true }).click();
  },
};
const SCREENS: Screen[] = [
  { name: 'dashboard', url: '/dashboard' },
  { name: 'sales', url: '/sales' },
  { name: 'orders', url: '/orders' },
  { name: 'customers', url: '/customers' },
  { name: 'inventory', url: '/inventory' },
  { name: 'suppliers', url: '/suppliers' },
  { name: 'reports', url: '/reports' },
  { name: 'settings', url: '/settings' },
  { name: 'referral', url: '/referral' },
  { name: 'modal-new-po', url: '/suppliers', open: async (p) => {
    await p.getByRole('button', { name: 'المشتريات والمرتجعات' }).first().click();
    await p.getByRole('button', { name: 'إنشاء أمر شراء' }).first().click();
  } },
  ORDER_PAGE,
  ORDER_PICK,
  QUICK_CUSTOMER,
  ORDER_PIECE,
  { name: 'modal-add-product', url: '/inventory', open: (p) => p.getByRole('button', { name: 'إضافة منتج' }).first().click() },
  CUSTOMER_PAGE,
  ORDER_PART,
  CUSTOMER_PART,
  CUSTOMER_CHOSEN,
  { name: 'modal-add-supplier', url: '/suppliers', open: (p) => p.getByRole('button', { name: /إضافة مورد/ }).first().click() },
  { name: 'modal-add-staff', url: '/settings?tab=staff', open: (p) => p.getByRole('button', { name: 'إضافة موظف' }).first().click() },
  // seen-measurement-templates-task.md, phase 7: the new screens -- the measurement templates and
  // tailoring options, the shop-option window, and the views tablist in the customer form.
  { name: 'settings-measurements', url: '/settings?tab=measurements' },
  { name: 'modal-new-style-option', url: '/settings?tab=measurements', open: (p) => p.getByRole('button', { name: 'إضافة خيار' }).first().click() },
  { name: 'modal-new-measurement', url: '/settings?tab=measurements', open: (p) => p.getByRole('button', { name: 'مقاس جديد', exact: true }).first().click() },
  // seen-referral-program-fix-unify-task.md, phase 5: the partner's sign-up (a
  // shop owner signed in still sees it) and the transfer request (it opens at
  // a balance of the minimum: set here, the guard runs last).
  // seen-figure-template-thobe-redesign-task.md, phase 6: the figure view (the boxes on the thobe).
  { name: 'modal-customer-figure', url: '/customers/new', open: async (p) => { await customerTab(p, 'measures'); await p.getByRole('tab', { name: 'رسومي' }).first().click(); } },
  { name: 'partner-login', url: '/partner/login', open: (p) => p.getByRole('button', { name: 'إنشاء حساب جديد' }).click() },
  { name: 'modal-withdraw', url: '/referral', open: async (p) => {
    await db().from('referral_wallets').upsert({ tenant_id: SHOP.tenantId, balance: 1000, total_earned: 1000 });
    await p.reload();
    await p.getByRole('button', { name: /اطلب تحويل المبلغ/ }).click();
  } },
];

/** Runs in the page: the measurements (appendix A of the task, and the rest of phase 0). */
function measure(width: number) {
  const vis = (e: Element) => {
    const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const label = (e: Element) => ((e.getAttribute('aria-label') || (e as HTMLInputElement).placeholder || e.textContent || e.tagName) + '').trim().replace(/\s+/g, ' ').slice(0, 50);
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];

  if (document.documentElement.scrollWidth > window.innerWidth + 1) {
    out.push({ level: 'fail', check: 'horizontal-scroll', detail: `${document.documentElement.scrollWidth} > ${window.innerWidth}` });
  }

  // Who scrolls (finding 06): the page itself, not <main>, on a long screen.
  const main = document.querySelector('main');
  const pageScrolls = document.documentElement.scrollHeight > window.innerHeight + 1;
  if (main && !pageScrolls && main.scrollHeight > main.clientHeight + 1) {
    out.push({ level: 'warn', check: 'scroll-in-main', detail: `main ${main.scrollHeight}/${main.clientHeight}, page ${document.documentElement.scrollHeight}/${window.innerHeight}` });
  }

  // Scope to the open dialog, if one is open (else the page behind it counts).
  const overlays = [...document.querySelectorAll('[role=dialog],[aria-modal=true],.fixed.inset-0')].filter(vis);
  const top = overlays[overlays.length - 1] as HTMLElement | undefined;
  const root: Element = top ?? document.body;
  if (top) {
    const dialog = top.closest('[role=dialog]') ?? top.querySelector('[role=dialog]') ?? (top.getAttribute('role') === 'dialog' ? top : null);
    if (!dialog || dialog.getAttribute('aria-modal') !== 'true') out.push({ level: 'fail', check: 'dialog-role', detail: 'no role=dialog + aria-modal=true' });
    if (!root.contains(document.activeElement)) out.push({ level: 'fail', check: 'dialog-focus', detail: `focus on ${document.activeElement?.tagName}` });
    for (const b of [...root.querySelectorAll('button')].filter(vis)) {
      const r = b.getBoundingClientRect();
      const x = r.left + r.width / 2; const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue;
      // Scrolled out of its scrolling panel: not visible, not covered.
      let clipped = false;
      for (let n = b.parentElement; n && n !== document.body; n = n.parentElement) {
        const st = getComputedStyle(n);
        if (/(auto|scroll|hidden)/.test(st.overflowY + st.overflowX)) {
          const pr = n.getBoundingClientRect();
          if (y < pr.top || y > pr.bottom || x < pr.left || x > pr.right) { clipped = true; break; }
        }
      }
      if (clipped) continue;
      const hit = document.elementFromPoint(x, y);
      if (hit && !b.contains(hit) && !root.contains(hit)) out.push({ level: 'fail', check: 'covered-button', detail: `«${label(b)}» under ${hit.tagName}.${(hit as HTMLElement).className?.toString().slice(0, 40)}` });
    }
  }

  // A measurement's box on the thobe (seen-figure-template-thobe-redesign-task.md): its field is
  // the box's value line; the 55px box is the target -- checked for overlap below instead.
  const ctrls = [...root.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),select,[role=combobox],[data-field-control]')]
    .filter(vis).filter((c) => !c.closest('[data-figure-chip]'));
  // A row is the fields at one height in the same column: side-by-side
  // columns marked data-layout-column (a list beside its preview) each keep
  // their own rows, every field still checked against its neighbours.
  const rows: Array<{ t: number; b: number; col: Element | null; items: Array<{ r: DOMRect; e: Element }> }> = [];
  for (const c of ctrls) {
    const r = c.getBoundingClientRect();
    const col = c.closest('[data-layout-column]');
    const row = rows.find((g) => g.col === col && r.top < g.b && r.bottom > g.t);
    if (row) { row.items.push({ r, e: c }); row.t = Math.min(row.t, r.top); row.b = Math.max(row.b, r.bottom); }
    else rows.push({ t: r.top, b: r.bottom, col, items: [{ r, e: c }] });
  }
  for (const g of rows.filter((x) => x.items.length > 1)) {
    const tops = g.items.map((i) => i.r.top);
    const d = Math.max(...tops) - Math.min(...tops);
    if (d > 2) out.push({ level: 'fail', check: 'misaligned-row', detail: `${Math.round(d)}px: ${g.items.map((i) => `«${label(i.e)}»@${Math.round(i.r.top)}`).join(' ')}` });
  }
  const heights: Record<string, number> = {};
  for (const c of ctrls) {
    if (c.tagName === 'TEXTAREA') continue;
    let h = Math.round(c.getBoundingClientRect().height);
    // A field with its name or its buttons in one drawn box («السعر», «الكمية», «الخياط»): the box is the field.
    for (let e = c.parentElement, up = 0; e && up < 5; e = e.parentElement, up++) {
      const p = Math.round(e.getBoundingClientRect().height);
      if (p > h + 2) break;
      if (parseFloat(getComputedStyle(e).borderTopWidth) >= 1) { h = Math.max(h, p); break; }
    }
    // seen-order-measure-inline-task.md: on a computer the new order's column (the piece's card over the payment) has
    // the approved mockup's 44 and 42px fields, which is how the page needs no scroll at 1366x657. Not on a phone.
    if (innerWidth >= 900 && h >= 42 && c.closest('[data-order-side]')) continue;
    if (h !== 48) heights[h] = (heights[h] || 0) + 1;
  }
  if (Object.keys(heights).length) out.push({ level: 'fail', check: 'field-height', detail: `not 48: ${JSON.stringify(heights)}` });

  let small = 0; let under44 = 0; const smallNames: string[] = [];
  for (const t of [...root.querySelectorAll('button,a[href],[role=button],input[type=checkbox],input[type=radio]')].filter(vis)) {
    // A checkbox's tap area is its label; a 1px element is visually hidden (the skip link until focused).
    const box = (t.matches('input[type=checkbox],input[type=radio]') && t.closest('label')) || t;
    const r = box.getBoundingClientRect();
    if (r.width <= 1 && r.height <= 1) continue;
    // WCAG 2.5.8's exception: the same action has a full-size control on the page (the measurement drawing's zones).
    if (t.closest('[data-equivalent-target]')) continue;
    if (r.width < 24 || r.height < 24) { small += 1; if (smallNames.length < 6) smallNames.push(`«${label(t)}» ${Math.round(r.width)}x${Math.round(r.height)}`); }
    else if (width <= 1024 && (r.width < 44 || r.height < 44)) under44 += 1;
  }
  if (small) out.push({ level: 'fail', check: 'target-under-24', detail: `${small}: ${smallNames.join(', ')}` });
  if (under44) out.push({ level: 'warn', check: 'target-under-44', detail: String(under44) });

  const cut: string[] = [];
  for (const e of [...root.querySelectorAll('*')]) {
    const s = getComputedStyle(e);
    if (s.textOverflow === 'ellipsis' && (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1 && vis(e)) cut.push(label(e));
  }
  if (cut.length) out.push({ level: 'warn', check: 'cut-text', detail: `${cut.length}: ${cut.slice(0, 6).map((c) => `«${c}»`).join(' ')}` });
  // No measurement box on the thobe lies on another.
  const chips = [...root.querySelectorAll('[data-figure-chip]')].filter(vis).map((c) => ({ k: (c as HTMLElement).dataset.field, r: c.getBoundingClientRect() }));
  for (let i = 0; i < chips.length; i++) {
    for (let j = i + 1; j < chips.length; j++) {
      const a = chips[i].r; const b = chips[j].r;
      if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) {
        out.push({ level: 'fail', check: 'figure-chip-overlap', detail: `${chips[i].k} / ${chips[j].k}` });
      }
    }
  }
  return out;
}

/**
 * T9 (seen-live-audit-round2-2026-12-02-task.md): the assistant's button sat on the
 * inventory's actions and the point of sale's last products. A floating button
 * covers what scrolls under it; the fault is a control that stays under it with
 * every scroll area at its end -- no room was left after the last row.
 */
async function underAssistant() {
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];
  const fab = document.querySelector('[data-ai-fab]');
  if (!fab || getComputedStyle(fab).display === 'none') return out;
  // CI's test shop has the assistant off: its frame is there, empty. A stand-in of
  // the real button's size takes its place, so the room is measured all the same:
  // «اسأل سالم», Salem's picture and name in a pill (seen-assistant-salem-chat-task.md, item 13).
  let standIn: HTMLElement | null = null;
  if (!fab.getBoundingClientRect().width) {
    standIn = document.createElement('div');
    standIn.style.cssText = 'width:150px;height:52px';
    fab.appendChild(standIn);
  }
  const f = fab.getBoundingClientRect();
  if (!f.width || !f.height) { standIn?.remove(); return out; }
  const doc = document.scrollingElement as HTMLElement;
  window.scrollTo({ top: doc.scrollHeight, behavior: 'instant' as ScrollBehavior });
  doc.scrollTop = doc.scrollHeight;
  for (const n of document.querySelectorAll<HTMLElement>('*')) {
    if (n.scrollHeight > n.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) n.scrollTop = n.scrollHeight;
  }
  // Two frames: the page settles where it was scrolled before anything is measured.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const at = `page ${Math.round(doc.scrollTop)}+${doc.clientHeight}/${doc.scrollHeight}`;
  for (const e of document.querySelectorAll<HTMLElement>('button,a[href],input,select,[role=button],[role=switch]')) {
    if (fab.contains(e)) continue;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.right < f.left || r.left > f.right || r.bottom < f.top || r.top > f.bottom) continue;
    // Nine points across the control: half under the button is still under it.
    let covered = false;
    for (const fx of [0.2, 0.5, 0.8]) for (const fy of [0.2, 0.5, 0.8]) {
      const x = r.left + r.width * fx; const y = r.top + r.height * fy;
      if (covered || x < f.left || x > f.right || y < f.top || y > f.bottom) continue;
      let shown = true;
      for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) {
        const st = getComputedStyle(n);
        if (/(auto|scroll|hidden)/.test(st.overflowY + st.overflowX)) {
          const pr = n.getBoundingClientRect();
          if (y < pr.top || y > pr.bottom || x < pr.left || x > pr.right) { shown = false; break; }
        }
      }
      const hit = shown ? document.elementFromPoint(x, y) : null;
      if (hit && fab.contains(hit)) covered = true;
    }
    if (covered) {
      out.push({ level: 'fail', check: 'under-assistant', detail: `«${((e.getAttribute('aria-label') || e.textContent || e.tagName) + '').trim().replace(/\s+/g, ' ').slice(0, 40)}» (${at})` });
    }
  }
  standIn?.remove();
  return out;
}

/**
 * The new-order page (seen-quick-start-and-no-scroll-order-task.md, phase 3; before it
 * seen-order-page-no-scroll-task.md): a page and not a window; the customer a line and each
 * piece a button in one line with one card for the chosen one, the measurements and the
 * preferences beside them (seen-order-measure-inline-task.md); the page the window's height and
 * nothing scrolling; the money and the save whole on screen; on a phone the button bar on the
 * screen's bottom edge; and no field left under it by Tab.
 */
async function orderPage() {
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];
  const form = document.querySelector('[data-tailoring-order-form]');
  if (!form) return [{ level: 'fail' as const, check: 'order-page', detail: 'no form' }];
  // A page, not a window (seen-order-page-look-saudi-names-task.md): the app's page header, no × and no dialog.
  const title = form.querySelector('h2')?.textContent?.trim();
  if (title !== 'طلب جديد') out.push({ level: 'fail', check: 'order-page-frame', detail: `h2 «${title ?? ''}»` });
  if (document.querySelector('[role=dialog]') || form.querySelector('button[aria-label="إغلاق"]')) out.push({ level: 'fail', check: 'order-page-frame', detail: 'a window or its × is shown' });
  // The customer is chosen in its field; one card for the chosen piece; the measurements and the preferences on the page.
  if (!form.querySelector('[data-order-customer]')) out.push({ level: 'fail', check: 'order-customer-card', detail: 'no customer card' });
  const cards = form.querySelectorAll('[data-order-piece-card]').length;
  if (cards !== 1) out.push({ level: 'fail', check: 'order-piece-card', detail: `${cards} cards of a piece` });
  if (!form.querySelector('[data-order-measure]')) out.push({ level: 'fail', check: 'order-measure', detail: 'no measurements and preferences on the order' });

  // seen-quick-start-and-no-scroll-order-task.md, phase 3: the page is the window's height and
  // never scrolls. The money is whole on screen (under the piece's card from 900px, in its own
  // tab under that); on a phone the bar is on the screen's bottom edge.
  const de = document.documentElement;
  if (de.scrollHeight > window.innerHeight + 1) out.push({ level: 'fail', check: 'order-page-fit', detail: `the page is ${de.scrollHeight} of ${window.innerHeight}` });
  const bar = form.querySelector('[data-order-actions]') as HTMLElement | null;
  const save = form.querySelector('[data-order-save]') as HTMLElement | null;
  const side = form.querySelector('[data-order-side]') as HTMLElement | null;
  const money = form.querySelector('[data-order-money]') as HTMLElement | null;
  if (!save) out.push({ level: 'fail', check: 'order-actions', detail: 'no save button in the bar' });
  else {
    const r = save.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (r.top < 0 || r.bottom > window.innerHeight + 0.5 || !hit || !save.contains(hit)) {
      out.push({ level: 'fail', check: 'order-actions', detail: `the save button at ${Math.round(r.top)}-${Math.round(r.bottom)} of ${window.innerHeight}` });
    }
  }
  if (bar && window.innerWidth < 900) {
    const gap = window.innerHeight - bar.getBoundingClientRect().bottom;
    if (Math.abs(gap) > 1) out.push({ level: 'fail', check: 'order-save-bar', detail: `${Math.round(gap)}px under the bar` });
  }
  // The money column, where it shows: whole, above the save, with no scroll of its own.
  if (side && side.clientHeight > 0) {
    if (side.scrollHeight > side.clientHeight + 1) out.push({ level: 'fail', check: 'order-money-side', detail: `the column is ${side.scrollHeight} of ${side.clientHeight}` });
    const m = money?.getBoundingClientRect();
    const top = bar?.getBoundingClientRect().top ?? window.innerHeight;
    if (!m || m.height === 0 || m.top < 0 || m.bottom > top + 1) out.push({ level: 'fail', check: 'order-money-side', detail: `the money at ${m ? `${Math.round(m.top)}-${Math.round(m.bottom)}` : 'nowhere'}, the bar at ${Math.round(top)}` });
  } else if (window.innerWidth >= 900) {
    out.push({ level: 'fail', check: 'order-money-side', detail: 'no money column beside the pieces' });
  }
  // Keyboard: a field reached with Tab is not left under the phone's button bar.
  if (bar && window.innerWidth < 900) {
    const fields = [...form.querySelectorAll('button, input, textarea, select')]
      // Only what Tab reaches: not the image inputs behind «تصوير» (tabindex -1).
      .filter((e) => !(e as HTMLButtonElement).disabled && (e as HTMLElement).offsetParent && !bar.contains(e) && (e as HTMLElement).tabIndex >= 0 && !e.closest('[aria-hidden="true"]')) as HTMLElement[];
    const under: string[] = [];
    for (const e of fields) {
      e.focus();
      const r = e.getBoundingClientRect(), b = bar.getBoundingClientRect();
      if (r.bottom > b.top + 2) under.push(`${(e.getAttribute('aria-label') || e.textContent || (e as HTMLInputElement).placeholder || e.tagName).trim().slice(0, 20)} ${Math.round(r.top)}-${Math.round(r.bottom)}/bar ${Math.round(b.top)}/${window.innerHeight}`);
    }
    (document.activeElement as HTMLElement | null)?.blur();
    if (under.length) out.push({ level: 'fail', check: 'order-focus-under-bar', detail: `${under.length} of ${fields.length}: ${under.slice(0, 4).join(' | ')}` });
  }
  return out;
}

/**
 * «المبيعات» and the assistant (seen-assistant-button-sales-side-task.md): with the cashier's side
 * cart on screen the floating button is hidden and «المساعد» (when the assistant is on) sits at the
 * tab bar's end, the left, off the cart; without the cart the floating button is bottom left, as on
 * every page -- never beside the sidebar on the right. CI's shop has the assistant off: its frame
 * is still placed, so where it would be is measured all the same.
 */
async function salesAssistant() {
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];
  const fab = document.querySelector<HTMLElement>('[data-ai-fab]');
  if (!fab) return out;
  const cart = document.querySelector<HTMLElement>('[data-pos-cart="side"]');
  const c = cart?.getBoundingClientRect();
  const hidden = getComputedStyle(fab).display === 'none';
  if (c && c.width > 0 && window.innerWidth >= 1024) {
    if (!hidden) out.push({ level: 'fail', check: 'sales-assistant', detail: 'the floating button shows with the cashier\'s cart on screen' });
    const tab = document.querySelector<HTMLElement>('[data-sales-assistant]')?.getBoundingClientRect();
    if (tab && tab.left > window.innerWidth / 2) out.push({ level: 'fail', check: 'sales-assistant', detail: `«المساعد» is on the right (${Math.round(tab.left)}px)` });
    if (tab && !(tab.right < c.left || tab.left > c.right || tab.bottom <= c.top || tab.top >= c.bottom)) {
      out.push({ level: 'fail', check: 'sales-assistant', detail: '«المساعد» is over the cart' });
    }
  } else {
    if (hidden) out.push({ level: 'fail', check: 'sales-assistant', detail: 'the floating button is hidden without the cart on screen' });
    const f = fab.getBoundingClientRect();
    if (f.left > window.innerWidth / 2) out.push({ level: 'fail', check: 'sales-assistant', detail: `the floating button is on the right (${Math.round(f.left)}px), not bottom left` });
  }
  return out;
}
const SALES_ASSISTANT: Screen = { name: 'sales-assistant', url: '/sales', checks: salesAssistant };

/**
 * seen-pos-product-grid-task.md, phase 3: the POS product tiles. Every tile in a row as tall as
 * the rest («تفصيل جديد» too), nothing inside a tile spilling out of it or over its picture's
 * neighbour, a tile at least 120px wide. The page's own sideways scroll is measure()'s.
 */
async function posGrid() {
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];
  const tiles = [...document.querySelectorAll<HTMLElement>('[data-new-order], [data-pos-tile]')].filter((t) => t.offsetParent);
  const rows = new Map<number, DOMRect[]>();
  for (const t of tiles) {
    const r = t.getBoundingClientRect();
    if (r.width < 120) out.push({ level: 'fail', check: 'pos-grid', detail: `a tile ${Math.round(r.width)}px wide` });
    const row = rows.get(Math.round(r.top)) || [];
    row.push(r);
    rows.set(Math.round(r.top), row);
    for (const c of t.querySelectorAll<HTMLElement>('*')) {
      const k = c.getBoundingClientRect();
      if (k.width && (k.bottom > r.bottom + 1 || k.right > r.right + 1 || k.left < r.left - 1)) {
        out.push({ level: 'fail', check: 'pos-grid', detail: `«${(t.textContent || '').trim().slice(0, 30)}»: its content spills out of the tile` });
        break;
      }
    }
  }
  for (const [top, row] of rows) {
    const hs = row.map((r) => Math.round(r.height));
    if (Math.max(...hs) - Math.min(...hs) > 1) out.push({ level: 'fail', check: 'pos-grid', detail: `the row at ${top}px has tiles of ${[...new Set(hs)].join(' / ')}px` });
  }
  return out;
}
const POS_GRID: Screen = { name: 'pos-grid', url: '/sales', checks: posGrid };

/**
 * seen-readings-design-task.md, phase 4: the readings on «الرئيسية» and «التقارير». The cards in
 * a row of a ReadingGrid as tall as each other, no reading wider than itself (a table or a line
 * pushing out sideways), no text cut off at a reading's edge.
 */
async function readings() {
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];
  for (const grid of document.querySelectorAll<HTMLElement>('[data-reading-grid]')) {
    const rows = new Map<number, number[]>();
    for (const c of [...grid.children] as HTMLElement[]) {
      if (!c.offsetParent) continue;
      const r = c.getBoundingClientRect();
      const row = rows.get(Math.round(r.top)) || [];
      row.push(Math.round(r.height));
      rows.set(Math.round(r.top), row);
    }
    for (const [top, hs] of rows) {
      if (Math.max(...hs) - Math.min(...hs) > 1) out.push({ level: 'fail', check: 'reading-row-heights', detail: `a ${grid.dataset.readingGrid} row at ${top}px: ${[...new Set(hs)].join(' / ')}px` });
    }
  }
  for (const card of document.querySelectorAll<HTMLElement>('[data-reading]')) {
    if (!card.offsetParent) continue;
    const name = (card.querySelector('h3')?.textContent || card.textContent || '').trim().slice(0, 30);
    if (card.scrollWidth > card.clientWidth + 1) out.push({ level: 'fail', check: 'reading-overflow', detail: `«${name}»: ${card.scrollWidth}px in ${card.clientWidth}px` });
    const box = card.getBoundingClientRect();
    // Text no one sees is not clipped: a table's head is sr-only under 640 (1px, overflow hidden).
    const unseen = (el: HTMLElement) => {
      for (let a: HTMLElement | null = el; a && a !== card; a = a.parentElement) {
        const r = a.getBoundingClientRect();
        if ((r.width <= 1 || r.height <= 1) && getComputedStyle(a).overflow === 'hidden') return true;
      }
      return false;
    };
    // Cut at the bottom, not the side: a line clamp hides the rest of a title in
    // its own box, so the edge check below never sees it (the staging trial,
    // 13 Dec: «إجمالي المرتجعات…» at 390).
    for (const t of card.querySelectorAll<HTMLElement>('*')) {
      const s = getComputedStyle(t);
      const clamp = s.getPropertyValue('-webkit-line-clamp');
      const cut = (clamp && clamp !== 'none') || s.textOverflow === 'ellipsis';
      if (cut && !unseen(t) && (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1)) {
        out.push({ level: 'fail', check: 'reading-cut', detail: `«${name}»: «${(t.textContent || '').trim().slice(0, 30)}» ends in «…»` });
        break;
      }
    }
    for (const t of card.querySelectorAll<HTMLElement>('h3, span, p, td, th, a, button')) {
      if (unseen(t)) continue;
      const k = t.getBoundingClientRect();
      if (k.width && (k.right > box.right + 1 || k.left < box.left - 1)) {
        out.push({ level: 'fail', check: 'reading-clipped', detail: `«${name}»: «${(t.textContent || '').trim().slice(0, 30)}» past the card's edge` });
        break;
      }
    }
  }
  return out;
}
const REPORT_TABS = ['general', 'financial', 'profit_loss', 'orders', 'inventory', 'staff', 'suppliers_purchases', 'vat', 'zreports'] as const;
const reportTab = (id: string): Screen => ({
  name: `reports-${id}`, url: '/reports', checks: readings,
  open: async (p) => { await p.locator(`#tab-btn-${id}`).click(); },
});
const ROLE_HOMES: Array<{ who: 'owner' | 'manager' | 'accountant' | 'warehouse' | 'cashier'; url: string }> = [
  { who: 'owner', url: '/dashboard' }, { who: 'manager', url: '/dashboard' }, { who: 'accountant', url: '/dashboard' },
  { who: 'warehouse', url: '/dashboard' }, { who: 'cashier', url: '/orders' },
];

async function measureScreen(page: Page, width: number, s: Screen) {
  try {
    await page.goto(s.url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    if (s.open) { await s.open(page); await page.waitForTimeout(1200); }
    for (const f of await page.evaluate(measure, width)) findings.push({ width, screen: s.name, ...f });
    if (s.checks) for (const f of await page.evaluate(s.checks)) findings.push({ width, screen: s.name, ...f });
    const dir = path.join(OUT, String(width));
    mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(dir, `${s.name}.png`), fullPage: !s.open || !!s.checks });
    // After the picture: it scrolls every panel to its end.
    if (!s.open) for (const f of await page.evaluate(underAssistant)) findings.push({ width, screen: s.name, ...f });
  } catch (e) {
    findings.push({ width, screen: s.name, level: 'warn', check: 'not-measured', detail: (e as Error).message.split('\n')[0] });
  }
}

for (const width of WIDTHS) {
  test(`layout at ${width}`, async ({ page }) => {
    test.setTimeout(600_000);
    await page.setViewportSize({ width, height: HEIGHT[width] });
    page.setDefaultTimeout(8_000);
    await signIn(page, 'owner');
    for (const s of SCREENS) await measureScreen(page, width, s);
  });
}

// The order page's own table (the task's 1366x657 and 1920x969): two more widths, that page only.
for (const [width, height] of [[1366, 657], [1920, 969]] as const) {
  test(`order page at ${width}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(8_000);
    await signIn(page, 'owner');
    await measureScreen(page, width, ORDER_PAGE);
  });
}

// seen-assistant-button-sales-side-task.md, phase 3: «المبيعات» at the task's 1366 and 1920.
for (const [width, height] of [[1366, 768], [1920, 1080]] as const) {
  test(`sales and the assistant at ${width}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(8_000);
    await signIn(page, 'owner');
    await measureScreen(page, width, SALES_ASSISTANT);
  });
}

// seen-pos-product-grid-task.md, phase 3: the POS grid at the task's four sizes.
for (const [width, height] of [[1366, 768], [1920, 1080], [768, 1024], [390, 844]] as const) {
  test(`the POS grid at ${width}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(8_000);
    await signIn(page, 'owner');
    await measureScreen(page, width, POS_GRID);
  });
}

// seen-customer-page-no-scroll-task.md, phase 3: the customer page at its task's seven sizes
// (1280x800, 390x844 and 360x740 are in the main table above), its screens and its checks.
for (const [width, height] of [[1366, 768], [1440, 900], [1920, 1080], [768, 1024]] as const) {
  test(`customer page at ${width}x${height}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(8_000);
    await signIn(page, 'owner');
    for (const s of [CUSTOMER_PAGE, CUSTOMER_PART, CUSTOMER_CHOSEN]) await measureScreen(page, width, s);
  });
}

// seen-readings-design-task.md, phase 4: each job's «الرئيسية» and every reports tab, at the task's four sizes.
for (const [width, height] of [[1366, 768], [1920, 1080], [768, 1024], [390, 844]] as const) {
  for (const home of ROLE_HOMES) {
    test(`the ${home.who}'s readings at ${width}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height });
      page.setDefaultTimeout(8_000);
      await signIn(page, home.who);
      await measureScreen(page, width, { name: `home-${home.who}`, url: home.url, checks: readings });
    });
  }
  test(`the reports tabs at ${width}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(8_000);
    await signIn(page, 'owner');
    for (const id of REPORT_TABS) await measureScreen(page, width, reportTab(id));
  });
}

test.afterAll(() => {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(findings, null, 2));
  const fails = findings.filter((f) => f.level === 'fail');
  const byCheck: Record<string, number> = {};
  for (const f of fails) byCheck[f.check] = (byCheck[f.check] || 0) + 1;
  console.log(`[layout] ${fails.length} fail, ${findings.length - fails.length} warn: ${JSON.stringify(byCheck)}`);
  if (process.env.GOLDEN_LAYOUT_STRICT) expect(fails, 'layout guard').toEqual([]);
});
