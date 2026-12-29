/**
 * What Salem sends on his own (seen-salem-employee-task.md, phase 4). Ready texts filled with the shop's numbers
 * (salem_shop_facts) -- no AI, so no cost and no made-up number. Each kind has four wordings and the day picks
 * one, so the same wording never comes two days running. How he talks: a line or two, no bullet, colon, star or
 * « », English digits, no emoji; the order number is a link that opens it.
 *
 *   composeWelcome  the first open of the day: the greeting, yesterday, at most two for today, «أنا موجود».
 *   composeRound    every two hours: the most important first, at most two, none already sent today.
 *   reminderNudge   «قلت لي أذكرك…» when its time comes.
 *
 * Every kind follows the employee's permissions: orders.view for the orders, the owner for ZATCA,
 * shifts.manage for the shift, inventory.view for the stock, reports.financial for any amount.
 */

export interface OrderRef { n: number; status?: string; days?: number }
interface OrderSet { count: number; orders: OrderRef[] }
export interface ShopFacts {
  today: string;
  hasOrders: boolean;
  dueToday: OrderSet;
  overdue: OrderSet;
  readyWaiting: OrderSet;
  stuck: OrderSet;
  openShiftSinceYesterday: boolean;
  zatcaUnsent: { count: number; first: string | null };
  deliveredYesterday: number;
  lastWorkDay: string | null;
}
export interface NudgeAccess { owner: boolean; orders: boolean; financial: boolean; shifts: boolean; inventory: boolean }
export interface LowStock { name: string; current_quantity: number | string; unit?: string | null }
export interface Nudge { kind: string; key: string; body: string }

/** The most messages in one two-hour check. */
export const ROUND_LIMIT = 2;
/** Today's items in the welcome. */
const WELCOME_TODAY = 2;

const DAY_MS = 86_400_000;
const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS);
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);

/** One of four wordings: the next one each day, so never the same two days running. */
export function pickVariant<T>(words: T[], day: string, salt: string): T {
  return words[(dayNumber(day) + hash(salt)) % words.length];
}

export const orderLink = (n: number) => `[طلب ${n}](/orders?q=${n})`;
const num = (v: number | string) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** «طلب»، «طلبين»، «3 طلبات»، «11 طلب». */
function orders(n: number): string {
  if (n === 1) return 'طلب';
  if (n === 2) return 'طلبين';
  return n <= 10 ? `${n} طلبات` : `${n} طلب`;
}
function days(n: number): string {
  if (n <= 1) return 'يوم';
  if (n === 2) return 'يومين';
  return n <= 10 ? `${n} أيام` : `${n} يوم`;
}
function ago(n: number): string {
  if (n <= 1) return 'أمس';
  return `قبل ${days(n)}`;
}

const UNITS: Record<string, string> = { meter: 'متر', yard: 'ياردة', roll: 'طاقة', piece: 'حبة', kg: 'كيلو', cm: 'سم' };
const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

/** Where the order is: «عند المعلم» in a men's tailoring shop, plain words elsewhere (salemTerms). */
function stage(status: string | undefined, vertical: string): string {
  const mens = vertical === 'mens_tailoring';
  switch (status) {
    case 'measurements_taken': return 'ما بدينا فيه';
    case 'cutting': return mens ? 'عند القصاص' : 'في القص';
    case 'sewing': return mens ? 'عند المعلم' : 'في الخياطة';
    case 'embroidery': return 'في التطريز';
    case 'ironing_packaging': return 'في الكوي والتغليف';
    default: return 'ما جهز';
  }
}
const keyOf = (kind: string, day: string, set: OrderSet) => `${kind}:${day}:${set.orders.map((o) => o.n).sort((a, b) => a - b).join(',')}`;

/** The table's kinds in its order (the reminders are their own), each only with its permission. */
function candidates(facts: ShopFacts, access: NudgeAccess, lowStock: LowStock[], vertical: string): Nudge[] {
  const day = facts.today;
  const out: Nudge[] = [];
  const v = (kind: string, words: string[]) => pickVariant(words, day, kind);

  if (access.orders && facts.dueToday.count > 0) {
    const first = facts.dueToday.orders[0];
    const L = orderLink(first.n);
    const S = stage(first.status, vertical);
    out.push({ kind: 'dueToday', key: keyOf('dueToday', day, facts.dueToday), body: facts.dueToday.count === 1
      ? v('dueToday', [`${L} موعده اليوم وباقي ${S}`, `${L} لازم يطلع اليوم، وهو باقي ${S}`, `اليوم موعد ${L}، وباقي ${S}`, `${L} موعد تسليمه اليوم وللحين ${S}`])
      : v('dueToday', [`عندنا ${orders(facts.dueToday.count)} موعدها اليوم وما جهزت، أولها ${L}`, `${orders(facts.dueToday.count)} لازم تطلع اليوم وباقي ما جهزت، منها ${L}`, `اليوم موعد ${orders(facts.dueToday.count)} وما جهزت للحين، أولها ${L}`, `باقي ${orders(facts.dueToday.count)} موعدها اليوم، أولها ${L}`]) });
  }
  if (access.orders && facts.overdue.count > 0) {
    const first = facts.overdue.orders[0];
    const L = orderLink(first.n);
    const W = ago(first.days ?? 1);
    out.push({ kind: 'overdue', key: keyOf('overdue', day, facts.overdue), body: facts.overdue.count === 1
      ? v('overdue', [`${L} كان موعده ${W}`, `${L} فات موعده، كان ${W}`, `تأخرنا في ${L}، موعده كان ${W}`, `${L} عدى موعده، كان ${W}`])
      : v('overdue', [`عندنا ${orders(facts.overdue.count)} فات موعدها، أقدمها ${L}`, `${orders(facts.overdue.count)} عدى موعدها، أقدمها ${L} كان ${W}`, `تأخرنا في ${orders(facts.overdue.count)}، أولها ${L}`, `فيه ${orders(facts.overdue.count)} فات موعدها، أولها ${L}`]) });
  }
  if (access.orders && facts.readyWaiting.count > 0) {
    const first = facts.readyWaiting.orders[0];
    const L = orderLink(first.n);
    const D = days(first.days ?? 3);
    out.push({ kind: 'readyWaiting', key: keyOf('readyWaiting', day, facts.readyWaiting), body: facts.readyWaiting.count === 1
      ? v('readyWaiting', [`${L} جاهز من ${D} وصاحبه ما جا`, `${L} له ${D} جاهز وما استلمه صاحبه`, `صاحب ${L} ما جا، والطلب جاهز من ${D}`, `${L} جاهز من ${D} وللحين ما انستلم`])
      : v('readyWaiting', [`عندنا ${orders(facts.readyWaiting.count)} جاهزة من 3 أيام وأكثر وأصحابها ما جوا، أقدمها ${L}`, `${orders(facts.readyWaiting.count)} جاهزة وأصحابها ما جوا، أقدمها ${L} من ${D}`, `فيه ${orders(facts.readyWaiting.count)} جاهزة وما انستلمت، أولها ${L}`, `أصحاب ${orders(facts.readyWaiting.count)} جاهزة ما جوا، أقدمها ${L}`]) });
  }
  if (access.owner && facts.zatcaUnsent.count > 0 && facts.zatcaUnsent.first) {
    const F = facts.zatcaUnsent.first;
    const many = facts.zatcaUnsent.count;
    out.push({ kind: 'zatca', key: `zatca:${day}:${many}:${F}`, body: many === 1
      ? v('zatca', [`فاتورة ${F} ما راحت لزاتكا`, `زاتكا ما استلمت فاتورة ${F}`, `فاتورة ${F} باقي ما وصلت زاتكا`, `فيه فاتورة ما راحت لزاتكا، رقمها ${F}`])
      : v('zatca', [`${many} فواتير ما راحت لزاتكا، أولها ${F}`, `زاتكا ما استلمت ${many} فواتير، أولها ${F}`, `باقي ${many} فواتير ما وصلت زاتكا، منها ${F}`, `فيه ${many} فواتير ما راحت لزاتكا، أولها ${F}`]) });
  }
  if (access.shifts && facts.openShiftSinceYesterday) {
    out.push({ kind: 'shift', key: `shift:${day}`, body: v('shift', ['وردية أمس باقي مفتوحة', 'الوردية من أمس للحين مفتوحة', 'فيه وردية من أمس ما انقفلت', 'لا تنسى تقفل وردية أمس، باقي مفتوحة']) });
  }
  if (access.inventory && lowStock.length > 0) {
    const first = lowStock[0];
    const left = `${num(first.current_quantity)}${first.unit && UNITS[first.unit] ? ` ${UNITS[first.unit]}` : ''}`;
    const names = lowStock.map((i) => i.name).sort().join(',');
    out.push({ kind: 'lowStock', key: `lowStock:${day}:${names}`, body: lowStock.length === 1
      ? v('lowStock', [`${first.name} باقي منه ${left}`, `${first.name} قرب يخلص، باقي ${left}`, `باقي من ${first.name} ${left} بس`, `${first.name} وصل حد التنبيه، باقي ${left}`])
      : v('lowStock', [`${lowStock.length} أصناف وصلت حد التنبيه، منها ${first.name} باقي منه ${left}`, `فيه ${lowStock.length} أصناف قربت تخلص، أقلها ${first.name}`, `${first.name} و${lowStock.length - 1} غيره وصلت حد التنبيه`, `باقي من ${first.name} ${left}، ومعه ${lowStock.length - 1} أصناف قربت تخلص`]) });
  }
  if (access.orders && facts.stuck.count > 0) {
    const first = facts.stuck.orders[0];
    const L = orderLink(first.n);
    const D = days(first.days ?? 4);
    const where = first.status === 'measurements_taken' ? 'وما بدينا فيه' : stage(first.status, vertical);
    out.push({ kind: 'stuck', key: keyOf('stuck', day, facts.stuck), body: facts.stuck.count === 1
      ? v('stuck', [`${L} له ${D} ${where}`, `${L} واقف ${where} من ${D}`, `من ${D} و${L} ${where}`, `${L} ما تحرك من ${D}، ${where}`])
      : v('stuck', [`${orders(facts.stuck.count)} واقفة في نفس المرحلة من 4 أيام وأكثر، أقدمها ${L}`, `فيه ${orders(facts.stuck.count)} ما تحركت من 4 أيام، أولها ${L}`, `${orders(facts.stuck.count)} لها 4 أيام وأكثر في نفس المرحلة، منها ${L}`, `${L} و${facts.stuck.count - 1} غيره واقفة من 4 أيام وأكثر`]) });
  }
  return out;
}

/** Every two hours: what is new since today's messages, the most important first, at most two. */
export function composeRound(input: { facts: ShopFacts; access: NudgeAccess; lowStock: LowStock[]; vertical: string; sent: Set<string> }): Nudge[] {
  return candidates(input.facts, input.access, input.lowStock, input.vertical)
    .filter((n) => !input.sent.has(n.key))
    .slice(0, ROUND_LIMIT);
}

/** The first open of the day: 2 messages for a new shop, 3 to 5 otherwise. */
export function composeWelcome(input: {
  facts: ShopFacts; access: NudgeAccess; lowStock: LowStock[]; vertical: string;
  firstName: string; hour: number; sales: { total: number; invoices: number } | null;
}): Nudge[] {
  const { facts, access, firstName, hour } = input;
  const day = facts.today;
  const name = firstName.trim();
  const you = name ? ` يا ${name}` : '';
  const hello = hour < 12
    ? pickVariant([`صباح الخير${you}`, `صباح الخير${you}، عساك بخير`, `يا هلا${name ? ` ${name}` : ''}، صباح الخير`, `صباح النور${you}`], day, 'am')
    : pickVariant([`مساء الخير${you}`, `مساء الخير${you}، عساك بخير`, `يا هلا${name ? ` ${name}` : ''}، مساء الخير`, `مساء النور${you}`], day, 'pm');
  const out: Nudge[] = [{ kind: 'welcome', key: `welcome:${day}:hello`, body: hello }];
  if (!facts.hasOrders) {
    out.push({ kind: 'welcome', key: `welcome:${day}:new`, body: 'أول ما تدخل طلب أبدأ أتابعه معك' });
    return out;
  }

  const yesterday = new Date((dayNumber(day) - 1) * DAY_MS).toISOString().slice(0, 10);
  const worked = access.financial && input.sales ? input.sales.invoices > 0 : facts.lastWorkDay === yesterday || facts.deliveredYesterday > 0;
  const delivered = facts.deliveredYesterday > 0 ? `سلمنا ${orders(facts.deliveredYesterday)}` : '';
  let past = '';
  if (worked) {
    if (access.financial && input.sales) {
      past = `أمس دخل ${num(input.sales.total)} ريال من ${input.sales.invoices} ${input.sales.invoices === 1 ? 'فاتورة' : 'فواتير'}${delivered ? `، و${delivered}` : ''}`;
    } else if (delivered) {
      past = `أمس ${delivered}`;
    }
  } else if (facts.lastWorkDay) {
    const gap = dayNumber(day) - dayNumber(facts.lastWorkDay);
    const when = gap <= 7 ? WEEKDAYS[new Date(`${facts.lastWorkDay}T00:00:00Z`).getUTCDay()] : facts.lastWorkDay;
    past = `أمس كان المحل مقفل، آخر يوم اشتغلنا فيه كان ${when}`;
  }
  if (past) out.push({ kind: 'welcome', key: `welcome:${day}:yesterday`, body: past });

  out.push(...candidates(facts, access, input.lowStock, input.vertical).slice(0, WELCOME_TODAY));
  out.push({ kind: 'welcome', key: `welcome:${day}:bye`, body: pickVariant(['إذا احتجتني بأي شي أنا موجود', 'إذا احتجت شي أنا موجود', 'أي شي تبيه قل لي', 'أنا هنا لو احتجت شي'], day, 'bye') });
  return out;
}

/** «قلت لي أذكرك…», when its time comes. */
export function reminderNudge(id: string, text: string, day: string): Nudge {
  const t = text.trim();
  return { kind: 'reminder', key: `reminder:${id}`, body: pickVariant([`قلت لي أذكرك ${t}`, `جا الوقت اللي قلت لي عليه، ${t}`, `لا تنسى ${t}، قلت لي أذكرك`, `هذا وقت اللي طلبته، ${t}`], day, id) };
}
