/**
 * seen-showcase-shop-task.md, phase 2: the showcase shop's 90 days, as a list of events in the order they
 * happened. scripts/demo/showcase/showcaseSql.ts plays them through the system's own functions.
 *
 * The days in data.json count back from today (`day: 7` = 7 days ago, `due: -4` = in 4 days). Friday is the
 * shop's day off: whatever falls on one moves to the Saturday after (question 3) -- but an event of today
 * stays today, and when today is a Friday the due dates of the orders still open, from today on, stay.
 * That depends on today's weekday, so a plan is made for each of the seven and the SQL takes today's.
 *
 * Every event has its day (`d`, 0 = today, after the Friday move) and its minute after 4 pm (`m`, 0..360:
 * the shop's working hours, 4 pm to 10 pm). Within a day: the tills open, then the purchases, the new
 * customers and orders, the stages, the deliveries and the cancellations, then the tills close (not today's).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Piece { garment: string; fabric: string; qty: number; price: number; meters: number }
export interface Order {
  n: number; day: number; due: number; stage: string; customer: number; pieces: Piece[];
  total: number; deposit: number; method: 'cash' | 'network'; final_method?: 'cash' | 'network'; done?: number;
  hero?: boolean; note?: string;
}
export interface Fabric {
  sku: string; name: string; image: string; sell: number; cost: number; thobe_price: number; min: number;
  used: number; purchases: number[]; left: number; category: string;
}
export interface Customer {
  name: string; phone: string; measurements: Record<string, number>; preferences: Record<string, string>;
  vip?: boolean; note?: string;
}
export interface ShowcaseData {
  fabrics: Fabric[]; customers: Customer[]; orders: Order[];
  suppliers: Array<{ name: string; phone: string }>; staff: Record<string, string>;
  purchase_days: number[]; pending_po: { day: number; supplier: number; lines: Array<{ sku: string; meters: number }> };
  offer: { name: string; days_before: number };
}

export const DATA_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data.json');
export function loadData(file = DATA_FILE): ShowcaseData {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as ShowcaseData;
}

/** The workshop's stages after «أخذ المقاسات», in order. */
export const STAGES = ['cutting', 'sewing', 'embroidery', 'ironing_packaging', 'ready'] as const;
/** «فرع النسيم»: every order whose number divides by 5 (phase 2, item 5). */
export const atSecondBranch = (n: number) => n % 5 === 0;
/** Two of the last ten closed tills are a little out (phase 2, item 8): how much, newest first. */
export const TILL_DIFFERENCES: Record<number, number> = { 2: -5, 6: 10 };

/**
 * An event, kept short because seven plans go into the SQL:
 *  - [d, m, 'open', till] / [d, m, 'close', till, difference]   till: 'c' cashier, 'b' branch manager, 'm' manager
 *  - [d, m, 'po', i] the i-th purchase, received;  [d, m, 'pending_po'];  [d, m, 'offer']
 *  - [d, m, 'customer', i] a customer with no order yet
 *  - [d, m, 'create', n, dueDay] / [d, m, 'stage', n, stage] / [d, m, 'deliver', n] / [d, m, 'cancel', n]
 *  - [d, m, 'mlink', i] a measurements link sent to customer i
 */
export type Event = [number, number, string, ...(string | number)[]];

/** ISO weekday (1 Monday .. 7 Sunday) of the day `d` days before a today of weekday `today`. */
export const weekdayOf = (today: number, d: number) => ((((today - 1 - d) % 7) + 7) % 7) + 1;
const FRIDAY = 5;

/** Where an event of day `d` lands: a past Friday moves to the Saturday after; today stays today. */
export function eventDay(today: number, d: number): number {
  return d > 0 && weekdayOf(today, d) === FRIDAY ? d - 1 : d;
}

/** Where a due date lands; `open` = the order is still open. */
export function dueDay(today: number, due: number, open: boolean): number {
  if (weekdayOf(today, due) !== FRIDAY) return due;
  if (today === FRIDAY && open && due <= 0) return due;
  return due - 1;
}

const OPEN = (o: Order) => o.stage !== 'delivered' && o.stage !== 'cancelled';

/** The days an order moves through its stages (raw day offsets, before the Friday move). */
export function stageDays(o: Order): Array<[string, number]> {
  if (o.stage === 'measurements_taken' || o.stage === 'cancelled') return [];
  const last = o.stage === 'delivered' ? STAGES.length : STAGES.indexOf(o.stage as (typeof STAGES)[number]) + 1;
  if (last < 1) throw new Error(`order ${o.n}: unknown stage ${o.stage}`);
  // Ready by its due date, or the day it went out if that came first; a stage still open was reached a
  // while ago (a third of the order's age), «جاهز» on its due date if that has passed.
  let end: number;
  if (o.stage === 'delivered') end = Math.min(o.day, Math.max(o.done ?? 0, o.due));
  else if (o.stage === 'ready') end = Math.min(o.day, Math.max(o.due, 0));
  else end = Math.floor(o.day / 3);
  const out: Array<[string, number]> = [];
  for (let j = 1; j <= last; j++) out.push([STAGES[j - 1], o.day - Math.round(((o.day - end) * j) / last)]);
  return out;
}

/** The day a cancelled order was called off: two days after it was made, never after today. */
export const cancelDay = (o: Order) => Math.max(0, o.day - 2);

type Kind = 'open' | 'po' | 'pending_po' | 'offer' | 'customer' | 'create' | 'mlink' | 'stage' | 'deliver' | 'cancel' | 'close';
const ORDER: Kind[] = ['open', 'po', 'pending_po', 'offer', 'customer', 'create', 'mlink', 'stage', 'deliver', 'cancel', 'close'];

/** The plan for a today of ISO weekday `today` (1..7). */
export function buildPlan(data: ShowcaseData, today: number): Event[] {
  const byDay = new Map<number, Array<{ kind: Kind; args: (string | number)[]; seq: number }>>();
  let seq = 0;
  const at = (d: number, kind: Kind, ...args: (string | number)[]) => {
    const day = eventDay(today, d);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day)!.push({ kind, args, seq: seq++ });
  };

  data.purchase_days.forEach((d, i) => at(d, 'po', i));
  at(data.pending_po.day, 'pending_po');
  at(data.offer.days_before, 'offer');

  const ordered = [...data.orders].sort((a, b) => a.n - b.n);
  const firstOrder = new Map<number, number>();
  for (const o of ordered) if (!firstOrder.has(o.customer)) firstOrder.set(o.customer, o.n);
  // A customer with no order yet came in on a day of their own, spread over the last month.
  data.customers.forEach((_, i) => { if (!firstOrder.has(i)) at(5 + ((i * 7) % 25), 'customer', i); });

  for (const o of ordered) {
    at(o.day, 'create', o.n, dueDay(today, o.due, OPEN(o)));
    if (o.hero) at(o.day, 'mlink', o.customer);
    for (const [stage, d] of stageDays(o)) at(d, 'stage', o.n, stage);
    if (o.stage === 'delivered') at(o.done ?? 0, 'deliver', o.n);
    if (o.stage === 'cancelled') at(cancelDay(o), 'cancel', o.n);
  }

  // The tills: the cashier's on a day with money at the main branch, the branch manager's at «فرع النسيم»,
  // the manager's for a refund in cash; all closed at the end of the day but today's.
  const money = (e: { kind: Kind; args: (string | number)[] }) => {
    const o = e.kind === 'create' || e.kind === 'deliver' || e.kind === 'cancel' ? data.orders.find((x) => x.n === e.args[0]) : null;
    if (!o) return null;
    if (e.kind === 'cancel') return o.final_method === 'cash' ? 'm' : null;
    return atSecondBranch(o.n) ? 'b' : 'c';
  };
  const days = [...byDay.keys()].sort((a, b) => b - a);
  const cashierCloses: Array<{ day: number }> = [];
  for (const day of days) {
    const list = byDay.get(day)!;
    const tills = new Set(list.map(money).filter(Boolean) as string[]);
    for (const till of ['c', 'b', 'm']) {
      if (!tills.has(till)) continue;
      list.push({ kind: 'open', args: [till], seq: seq++ });
      if (day > 0) {
        list.push({ kind: 'close', args: [till, 0], seq: seq++ });
        if (till === 'c') cashierCloses.push({ day });
      }
    }
  }
  // The difference on two of the cashier's last ten closed tills.
  const recent = cashierCloses.sort((a, b) => a.day - b.day);
  for (const [k, diff] of Object.entries(TILL_DIFFERENCES)) {
    const close = recent[Number(k)];
    if (!close) continue;
    const e = byDay.get(close.day)!.find((x) => x.kind === 'close' && x.args[0] === 'c')!;
    e.args[1] = diff;
  }

  const out: Event[] = [];
  for (const day of days) {
    const list = byDay.get(day)!.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.seq - b.seq);
    list.forEach((e, i) => {
      const m = e.kind === 'open' ? 0 : e.kind === 'close' ? 360 : Math.round(((i + 1) * 360) / (list.length + 1));
      out.push([day, m, e.kind, ...e.args]);
    });
  }
  return out;
}

/** The seven plans, by ISO weekday, for the SQL. */
export function allPlans(data: ShowcaseData): Record<number, Event[]> {
  const out: Record<number, Event[]> = {};
  for (let w = 1; w <= 7; w++) out[w] = buildPlan(data, w);
  return out;
}
