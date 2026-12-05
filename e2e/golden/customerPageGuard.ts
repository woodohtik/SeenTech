/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 4: the layout
 * guard's checks of «إضافة عميل جديد» (/customers/new), run in the page
 * (page.evaluate: nothing from outside the function).
 *
 *  - a page: its h2, no window
 *  - from a content width of 1024 the preferences and notes beside the data
 *    (at its left in Arabic), under it below
 *  - the preferences by their box's width: groups 1/2/3 to a row (34rem,
 *    62rem), options 3/4 (a group of 20rem); no option wider than its card
 *  - the save bar on screen at the top and the middle, flush with the
 *    screen's bottom at the end; no field reached with Tab under it
 *  - from 1024 the panel folds to a 56px strip at the side, the data column
 *    widens, the strip opens it back; below 1024 there is nothing to fold
 */
export async function customerPage() {
  const out: Array<{ level: 'fail' | 'warn'; check: string; detail: string }> = [];
  const steps = (document.documentElement.dataset.main || '').split(/\s+/);
  const wide = steps.includes('1024');
  const form = document.querySelector('[data-customer-form]') as HTMLElement | null;
  if (!form) return [{ level: 'fail' as const, check: 'customer-page', detail: 'no form' }];
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const firstRow = (els: Element[]) => { const t = els[0]?.getBoundingClientRect().top; return els.filter((e) => Math.abs(e.getBoundingClientRect().top - t) < 2).length; };
  const shown = (e: Element | null) => !!e && (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().width > 0;

  const title = form.querySelector('h2')?.textContent?.trim();
  if (title !== 'إضافة عميل جديد') out.push({ level: 'fail', check: 'customer-page-frame', detail: `h2 «${title ?? ''}»` });
  if (document.querySelector('[role=dialog]')) out.push({ level: 'fail', check: 'customer-page-frame', detail: 'a window is shown' });

  const cols = [...(form.querySelector('[data-cols]')?.children ?? [])].filter((e) => e.hasAttribute('data-layout-column')) as HTMLElement[];
  const [data, side] = cols;
  if (!data || !side) out.push({ level: 'fail', check: 'customer-columns', detail: `${cols.length} columns` });
  else {
    const d = data.getBoundingClientRect(), s = side.getBoundingClientRect();
    const rtl = getComputedStyle(form).direction === 'rtl';
    const beside = rtl ? s.right <= d.left + 1 : s.left >= d.right - 1;
    if (wide && !beside) out.push({ level: 'fail', check: 'customer-columns', detail: `the side panel is not beside the data (main ${steps.join(' ')})` });
    if (!wide && s.top < d.bottom - 1) out.push({ level: 'fail', check: 'customer-columns', detail: `two columns under 1024 (main ${steps.join(' ')})` });
  }

  // The preferences (the screen's open() unfolded them).
  for (const part of [...form.querySelectorAll('section[aria-labelledby^="style-part-"]')]) {
    const groups = [...part.querySelectorAll('[role=group]')];
    const box = part.parentElement as HTMLElement;
    const w = box.clientWidth;
    const want = Math.min(groups.length, w >= 992 ? 3 : w >= 544 ? 2 : 1);
    if (firstRow(groups) !== want) out.push({ level: 'fail', check: 'customer-style-groups', detail: `${part.getAttribute('aria-labelledby')}: ${firstRow(groups)} to a row, want ${want} (box ${w}px)` });
    for (const g of groups as HTMLElement[]) {
      const options = [...(g.lastElementChild?.children ?? [])] as HTMLElement[];
      const wantOpt = Math.min(options.length, g.clientWidth >= 320 ? 4 : 3);
      if (firstRow(options) !== wantOpt) out.push({ level: 'fail', check: 'customer-style-options', detail: `${g.getAttribute('aria-labelledby')}: ${firstRow(options)} to a row, want ${wantOpt} (group ${g.clientWidth}px)` });
      for (const o of options) {
        const pic = o.querySelector('svg, img');
        if (o.scrollWidth > o.clientWidth + 1 || (pic && pic.getBoundingClientRect().width > o.getBoundingClientRect().width + 1)) {
          out.push({ level: 'fail', check: 'customer-style-option-fit', detail: `${o.getAttribute('aria-label')} ${o.scrollWidth}/${o.clientWidth}` });
        }
      }
    }
  }

  // What scrolls: from lg up, Layout's content box, not the document.
  let doc = document.scrollingElement as HTMLElement;
  for (let p = form.parentElement; p; p = p.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) { doc = p; break; }
  }
  const bar = form.querySelector('[data-customer-actions]') as HTMLElement | null;
  const save = bar?.querySelector('button[type=submit]') as HTMLElement | null;
  if (!bar || !save) return [...out, { level: 'fail' as const, check: 'customer-actions', detail: 'no save bar' }];
  for (const at of ['top', 'middle'] as const) {
    doc.scrollTop = at === 'top' ? 0 : Math.round((doc.scrollHeight - doc.clientHeight) / 2);
    await frames();
    const r = save.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (r.top < 0 || r.bottom > window.innerHeight + 0.5 || !hit || !save.contains(hit)) {
      out.push({ level: 'fail', check: 'customer-actions', detail: `${at}: the save button at ${Math.round(r.top)}-${Math.round(r.bottom)} of ${window.innerHeight}` });
    }
  }
  doc.scrollTop = doc.scrollHeight;
  await frames();
  const gap = window.innerHeight - bar.getBoundingClientRect().bottom;
  if (Math.abs(gap) > 1) out.push({ level: 'fail', check: 'customer-save-bar', detail: `${Math.round(gap)}px under the bar at the end` });

  doc.scrollTop = 0;
  await frames();
  const fields = [...form.querySelectorAll('button, input, textarea, select')]
    .filter((e) => !(e as HTMLButtonElement).disabled && (e as HTMLElement).offsetParent && !bar.contains(e) && (e as HTMLElement).tabIndex >= 0 && !e.closest('[aria-hidden="true"]')) as HTMLElement[];
  const under: string[] = [];
  for (const e of fields) {
    e.focus();
    const r = e.getBoundingClientRect(), b = bar.getBoundingClientRect();
    if (r.bottom > b.top + 2) under.push(`${(e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 20)} ${Math.round(r.top)}-${Math.round(r.bottom)}/bar ${Math.round(b.top)}`);
  }
  (document.activeElement as HTMLElement | null)?.blur();
  if (under.length) out.push({ level: 'fail', check: 'customer-focus-under-bar', detail: `${under.length} of ${fields.length}: ${under.slice(0, 4).join(' | ')}` });
  doc.scrollTop = 0;
  await frames();

  // Folding the side panel.
  const fold = form.querySelector('button[aria-label="طي لليسار"]') as HTMLElement | null;
  const measurements = form.querySelector('section[aria-label="المقاسات"]') as HTMLElement | null;
  if (!wide) {
    if (shown(fold)) out.push({ level: 'fail', check: 'customer-fold', detail: 'a fold button under 1024' });
  } else if (!fold || !shown(fold)) {
    out.push({ level: 'fail', check: 'customer-fold', detail: 'no fold button from 1024' });
  } else {
    const before = measurements?.getBoundingClientRect().width ?? 0;
    fold.click();
    await wait(400);
    const strip = form.querySelector('button[aria-label="فتح التفضيلات والملاحظات"]') as HTMLElement | null;
    const after = measurements?.getBoundingClientRect().width ?? 0;
    if (!strip || !shown(strip)) out.push({ level: 'fail', check: 'customer-fold', detail: 'no strip after folding' });
    else {
      const s = strip.getBoundingClientRect(), d = data!.getBoundingClientRect();
      const rtl = getComputedStyle(form).direction === 'rtl';
      if (Math.abs(s.width - 56) > 1) out.push({ level: 'fail', check: 'customer-fold', detail: `strip ${Math.round(s.width)}px wide` });
      if (rtl ? s.right > d.left + 1 : s.left < d.right - 1) out.push({ level: 'fail', check: 'customer-fold', detail: 'the strip is not at the side' });
      if (after <= before + 100) out.push({ level: 'fail', check: 'customer-fold', detail: `the measurements stay ${Math.round(before)}→${Math.round(after)}px` });
      if (shown(side!)) out.push({ level: 'fail', check: 'customer-fold', detail: 'the panel still shows' });
      strip.click();
      await wait(400);
      if (!shown(side!)) out.push({ level: 'fail', check: 'customer-fold', detail: 'the strip does not open the panel back' });
    }
  }
  return out;
}
