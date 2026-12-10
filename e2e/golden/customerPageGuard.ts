/**
 * seen-customer-page-no-scroll-task.md, phase 3 (before it
 * seen-customer-page-style-prefs-home-tab-task.md, phase 4): the layout
 * guard's checks of «إضافة عميل جديد» (/customers/new), run in the page
 * (page.evaluate: nothing from outside the function).
 *
 *  - a page: its h2, no window
 *  - the window's height: the page scrolls neither way, and no box in it
 *    scrolls -- on every tab under 900px, and with the preferences folded
 *  - from 900px: the strip (name, mobile, organisation) above, the
 *    measurements and the preferences beside each other (the preferences at
 *    the left in Arabic); under 900px: tabs, «البيانات» first
 *  - the save bar flush with the screen's bottom, its save button on screen;
 *    no field reached with Tab under it
 *  - from 900px the preferences fold to a 56px strip, the measurements widen,
 *    the strip opens them back; under 900px there is nothing to fold
 */
export async function customerPage() {
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];
  const wide = window.innerWidth >= 900;
  const form = document.querySelector('[data-customer-form]') as HTMLElement | null;
  if (!form) return [{ level: 'fail' as const, check: 'customer-page', detail: 'no form' }];
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const shown = (e: Element | null) => !!e && (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().width > 0;
  const rtl = getComputedStyle(form).direction === 'rtl';

  const title = form.querySelector('h2')?.textContent?.trim();
  if (title !== 'إضافة عميل جديد') out.push({ level: 'fail', check: 'customer-page-frame', detail: `h2 «${title ?? ''}»` });
  if (document.querySelector('[role=dialog]')) out.push({ level: 'fail', check: 'customer-page-frame', detail: 'a window is shown' });

  // Nothing scrolls: not the page, not a box in it (a textarea with its own text aside).
  const fits = (at: string) => {
    const de = document.documentElement;
    if (de.scrollHeight > window.innerHeight + 1) out.push({ level: 'fail', check: 'customer-page-fit', detail: `${at}: the page is ${de.scrollHeight} of ${window.innerHeight}` });
    if (de.scrollWidth > window.innerWidth + 1) out.push({ level: 'fail', check: 'customer-page-fit', detail: `${at}: the page is ${de.scrollWidth} wide of ${window.innerWidth}` });
    for (const el of [...form.querySelectorAll('*')] as HTMLElement[]) {
      if (el.tagName === 'TEXTAREA' || !shown(el)) continue;
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) {
        const tag = `${el.tagName.toLowerCase()}${[...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}]`).join('')}`;
        out.push({ level: 'fail', check: 'customer-box-scroll', detail: `${at}: ${tag} ${el.scrollHeight} of ${el.clientHeight}` });
      }
    }
  };

  const bar = form.querySelector('[data-customer-actions]') as HTMLElement | null;
  const save = bar?.querySelector('button[type=submit]') as HTMLElement | null;
  if (!bar || !save) return [...out, { level: 'fail' as const, check: 'customer-actions', detail: 'no save bar' }];
  const barOk = (at: string) => {
    const r = save.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (r.top < 0 || r.bottom > window.innerHeight + 0.5 || !hit || !save.contains(hit)) {
      out.push({ level: 'fail', check: 'customer-actions', detail: `${at}: the save button at ${Math.round(r.top)}-${Math.round(r.bottom)} of ${window.innerHeight}` });
    }
    const gap = window.innerHeight - bar.getBoundingClientRect().bottom;
    if (Math.abs(gap) > 1) out.push({ level: 'fail', check: 'customer-save-bar', detail: `${at}: ${Math.round(gap)}px under the bar` });
  };
  const underBar = (at: string) => {
    const fields = [...form.querySelectorAll('button, input, textarea, select')]
      .filter((e) => !(e as HTMLButtonElement).disabled && (e as HTMLElement).offsetParent && !bar.contains(e) && (e as HTMLElement).tabIndex >= 0 && !e.closest('[aria-hidden="true"]')) as HTMLElement[];
    const under: string[] = [];
    for (const e of fields) {
      e.focus();
      const r = e.getBoundingClientRect(), b = bar.getBoundingClientRect();
      if (r.bottom > b.top + 2) under.push(`${(e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 20)} ${Math.round(r.top)}-${Math.round(r.bottom)}/bar ${Math.round(b.top)}`);
    }
    (document.activeElement as HTMLElement | null)?.blur();
    if (under.length) out.push({ level: 'fail', check: 'customer-focus-under-bar', detail: `${at}: ${under.length} of ${fields.length}: ${under.slice(0, 4).join(' | ')}` });
  };

  const strip = form.querySelector('[data-customer-strip]');
  const fields = form.querySelector('[data-measure-fields]') as HTMLElement | null;
  const panel = () => form.querySelector('[data-measure-panel]') as HTMLElement | null;
  const tabs = [...form.querySelectorAll('[data-measure-tabs] [data-tab]')] as HTMLElement[];

  if (wide) {
    if (tabs.length) out.push({ level: 'fail', check: 'customer-tabs', detail: `${tabs.length} tabs from 900px` });
    if (!shown(strip)) out.push({ level: 'fail', check: 'customer-strip', detail: 'no strip' });
    const p = panel();
    if (!shown(fields) || !shown(p)) out.push({ level: 'fail', check: 'customer-columns', detail: `measurements ${shown(fields)}, preferences ${shown(p)}` });
    else {
      const f = fields!.getBoundingClientRect(), s = p!.getBoundingClientRect(), t = strip!.getBoundingClientRect();
      if (rtl ? s.right > f.left + 1 : s.left < f.right - 1) out.push({ level: 'fail', check: 'customer-columns', detail: 'the preferences are not beside the measurements' });
      if (Math.min(f.top, s.top) < t.bottom - 1) out.push({ level: 'fail', check: 'customer-strip', detail: 'the strip is not above the measurements' });
    }
    fits('open');
    barOk('open');
    underBar('open');

    // Folding the preferences.
    const fold = form.querySelector('[data-side-fold]') as HTMLElement | null;
    if (!fold || !shown(fold)) out.push({ level: 'fail', check: 'customer-fold', detail: 'no fold button from 900px' });
    else {
      const before = fields?.getBoundingClientRect().width ?? 0;
      fold.click();
      await wait(400);
      const side = form.querySelector('[data-side-strip]') as HTMLElement | null;
      const after = fields?.getBoundingClientRect().width ?? 0;
      if (!side || !shown(side)) out.push({ level: 'fail', check: 'customer-fold', detail: 'no strip after folding' });
      else {
        const s = side.getBoundingClientRect(), f = fields!.getBoundingClientRect();
        if (Math.abs(s.width - 56) > 1) out.push({ level: 'fail', check: 'customer-fold', detail: `strip ${Math.round(s.width)}px wide` });
        if (rtl ? s.right > f.left + 1 : s.left < f.right - 1) out.push({ level: 'fail', check: 'customer-fold', detail: 'the strip is not at the side' });
        if (after <= before + 100) out.push({ level: 'fail', check: 'customer-fold', detail: `the measurements stay ${Math.round(before)}→${Math.round(after)}px` });
        if (shown(panel())) out.push({ level: 'fail', check: 'customer-fold', detail: 'the preferences still show' });
        fits('folded');
        barOk('folded');
        side.click();
        await wait(400);
        if (!shown(panel())) out.push({ level: 'fail', check: 'customer-fold', detail: 'the strip does not open the preferences back' });
      }
    }
  } else {
    const keys = tabs.map((b) => b.getAttribute('data-tab'));
    if (keys.join(' ') !== 'data measures figure') out.push({ level: 'fail', check: 'customer-tabs', detail: `tabs «${keys.join(' ')}» under 900px` });
    if (shown(form.querySelector('[data-side-fold]'))) out.push({ level: 'fail', check: 'customer-fold', detail: 'a fold button under 900px' });
    if (!shown(strip)) out.push({ level: 'fail', check: 'customer-strip', detail: '«البيانات» does not show the name and the mobile' });
    for (const b of tabs) {
      b.click();
      await wait(300);
      const at = `tab ${b.getAttribute('data-tab')}`;
      fits(at);
      barOk(at);
      underBar(at);
    }
    tabs[0]?.click();
    await wait(200);
  }
  return out;
}
