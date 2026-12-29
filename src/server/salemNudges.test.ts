import { describe, expect, it } from 'vitest';
import { composeRound, composeWelcome, orderLink, pickVariant, type NudgeAccess, type ShopFacts } from './salemNudges';

// seen-salem-employee-task.md, phase 4: what Salem sends on his own. Ready texts filled with the shop's numbers
// (no AI): a welcome on the first open of the day, then every two hours the most important first, at most two,
// each by the employee's permissions. No bullet, colon, star or « », English digits, and no emoji.

const facts = (over: Partial<ShopFacts> = {}): ShopFacts => ({
  today: '2026-12-29',
  hasOrders: true,
  dueToday: { count: 0, orders: [] },
  overdue: { count: 0, orders: [] },
  readyWaiting: { count: 0, orders: [] },
  stuck: { count: 0, orders: [] },
  openShiftSinceYesterday: false,
  zatcaUnsent: { count: 0, first: null },
  deliveredYesterday: 0,
  lastWorkDay: '2026-12-28',
  ...over,
});
const owner: NudgeAccess = { owner: true, orders: true, financial: true, shifts: true, inventory: true };
const reception: NudgeAccess = { owner: false, orders: true, financial: false, shifts: false, inventory: false };
const FORBIDDEN = /[•*«»():]|^\s*[-\d]+[.)]\s/m;
const bodies = (list: { body: string }[]) => list.map((n) => n.body);

describe('the order number is a blue link that opens it', () => {
  it('to the orders page searched by its number', () => {
    expect(orderLink(1045)).toBe('[طلب 1045](/orders?q=1045)');
  });
});

describe('pickVariant: four wordings, never the same two days running', () => {
  it('changes every day', () => {
    const words = ['أ', 'ب', 'ج', 'د'];
    const days = ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'];
    const picked = days.map((d) => pickVariant(words, d, 'x'));
    for (let i = 1; i < picked.length; i++) expect(picked[i]).not.toBe(picked[i - 1]);
    expect(new Set(picked).size).toBe(4);
  });
});

describe('the welcome', () => {
  const sales = { total: 2340, invoices: 7 };
  const base = { firstName: 'فهد', hour: 9, sales, lowStock: [], vertical: 'mens_tailoring' };

  it('morning by Riyadh: the greeting with the first name, yesterday, at most two for today, then «أنا موجود»', () => {
    const list = composeWelcome({ ...base, facts: facts({
      deliveredYesterday: 3,
      dueToday: { count: 1, orders: [{ n: 1045, status: 'sewing' }] },
      overdue: { count: 2, orders: [{ n: 1038, days: 1 }, { n: 1039, days: 3 }] },
      openShiftSinceYesterday: true,
    }), access: owner });
    const text = bodies(list);
    expect(text).toHaveLength(5);
    expect(text[0]).toMatch(/صباح/);
    expect(text[0]).toContain('فهد');
    expect(text[1]).toContain('2,340');
    expect(text[1]).toContain('7');
    expect(text[1]).toContain('3');
    expect(text[2]).toContain('[طلب 1045](/orders?q=1045)');
    expect(text[2]).toContain('عند المعلم');
    expect(text[3]).toContain('[طلب 1038](/orders?q=1038)');
    expect(text[4]).toMatch(/موجود|احتجت|تبيه|هنا/);
    for (const t of text) expect(t.replace(/\[[^\]]*\]\([^)]*\)/g, '')).not.toMatch(FORBIDDEN);
    // The today items carry their topic's key, so the next check does not send them again.
    expect(list[2].key).toBe('dueToday:2026-12-29:1045');
  });

  it('evening after noon', () => {
    expect(composeWelcome({ ...base, hour: 16, facts: facts(), access: owner })[0].body).toMatch(/مساء/);
  });

  it('without the financial permission: no amount anywhere, only what was delivered', () => {
    const text = bodies(composeWelcome({ ...base, facts: facts({ deliveredYesterday: 2 }), access: reception }));
    expect(text.join(' ')).not.toMatch(/ريال|2,340|فواتير|فاتورة/);
    expect(text[1]).toBe('أمس سلمنا طلبين');
  });

  it('the shop was closed yesterday: the last day it worked, by its name', () => {
    const text = bodies(composeWelcome({ ...base, sales: { total: 0, invoices: 0 }, facts: facts({ lastWorkDay: '2026-12-26' }), access: owner }));
    expect(text[1]).toContain('السبت');
    expect(text.join(' ')).not.toMatch(/دخل 0|0 ريال/);
  });

  it('a new shop: the welcome and «أول ما تدخل طلب أبدأ أتابعه معك», nothing else', () => {
    const text = bodies(composeWelcome({ ...base, sales: { total: 0, invoices: 0 }, facts: facts({ hasOrders: false, lastWorkDay: null }), access: owner }));
    expect(text).toHaveLength(2);
    expect(text[1]).toBe('أول ما تدخل طلب أبدأ أتابعه معك');
    expect(text.join(' ')).not.toMatch(/دخل 0/);
  });

  it('a ready-made shop: no «المعلم» or «القصاص»', () => {
    const text = bodies(composeWelcome({ ...base, vertical: 'ready_made', facts: facts({
      dueToday: { count: 1, orders: [{ n: 7, status: 'sewing' }] },
      stuck: { count: 1, orders: [{ n: 8, status: 'cutting', days: 5 }] },
    }), access: owner }));
    expect(text.join(' ')).not.toMatch(/المعلم|القصاص/);
  });
});

describe('the two-hour check', () => {
  const ctx = { lowStock: [], vertical: 'mens_tailoring', sent: new Set<string>() };

  it('the most important first, at most two', () => {
    const list = composeRound({ ...ctx, facts: facts({
      dueToday: { count: 1, orders: [{ n: 1045, status: 'cutting' }] },
      overdue: { count: 1, orders: [{ n: 1038, days: 1 }] },
      readyWaiting: { count: 2, orders: [{ n: 1030, days: 5 }, { n: 1031, days: 4 }] },
      openShiftSinceYesterday: true,
    }), access: owner });
    expect(bodies(list)).toHaveLength(2);
    expect(list[0].body).toContain('1045');
    expect(list[0].body).toContain('عند القصاص');
    expect(list[1].body).toContain('1038');
    expect(list[1].body).toMatch(/أمس/);
  });

  it('nothing new: nothing', () => {
    expect(composeRound({ ...ctx, facts: facts(), access: owner })).toEqual([]);
  });

  it('a topic already sent today is not sent again; once it changes, it is', () => {
    const due = facts({ dueToday: { count: 1, orders: [{ n: 1045, status: 'sewing' }] } });
    const sent = new Set(['dueToday:2026-12-29:1045']);
    expect(composeRound({ ...ctx, sent, facts: due, access: owner })).toEqual([]);
    const more = facts({ dueToday: { count: 2, orders: [{ n: 1045, status: 'sewing' }, { n: 1046, status: 'sewing' }] } });
    expect(composeRound({ ...ctx, sent, facts: more, access: owner })[0].key).toBe('dueToday:2026-12-29:1045,1046');
  });

  it('several orders for one reason: one message with the count', () => {
    const list = composeRound({ ...ctx, facts: facts({ overdue: { count: 4, orders: [{ n: 10, days: 6 }, { n: 11, days: 2 }] } }), access: owner });
    expect(list).toHaveLength(1);
    expect(list[0].body).toContain('4');
    expect(list[0].body).toContain('[طلب 10](/orders?q=10)');
  });

  it('by permission: the reception sees orders only -- no ZATCA, shift or stock', () => {
    const all = facts({
      zatcaUnsent: { count: 1, first: '212' },
      openShiftSinceYesterday: true,
    });
    const low = [{ name: 'الكوري الكحلي', current_quantity: 6, unit: 'yard' }];
    expect(composeRound({ ...ctx, lowStock: low, facts: all, access: reception })).toEqual([]);
    const forOwner = bodies(composeRound({ ...ctx, lowStock: low, facts: all, access: owner }));
    expect(forOwner[0]).toContain('212');
    expect(forOwner[0]).toMatch(/زاتكا/);
    expect(forOwner[1]).toMatch(/وردية/);
  });

  it('stock at its alert: the name and what is left', () => {
    const list = composeRound({ ...ctx, lowStock: [{ name: 'الكوري الكحلي', current_quantity: 6, unit: 'yard' }], facts: facts(), access: owner });
    expect(list[0].body).toContain('الكوري الكحلي');
    expect(list[0].body).toContain('6');
    expect(list[0].body).toContain('ياردة');
  });

  it('no forbidden marks in any of them', () => {
    const list = composeRound({ ...ctx, lowStock: [{ name: 'كتان', current_quantity: 2.5, unit: 'meter' }], facts: facts({
      dueToday: { count: 3, orders: [{ n: 1, status: 'sewing' }] },
      stuck: { count: 1, orders: [{ n: 2, status: 'embroidery', days: 4 }] },
      readyWaiting: { count: 1, orders: [{ n: 3, days: 3 }] },
    }), access: owner });
    for (const n of list) expect(n.body.replace(/\[[^\]]*\]\([^)]*\)/g, '')).not.toMatch(FORBIDDEN);
  });
});
