/**
 * The home page's own fields on the «الصفحات» tab
 * (seen-landing-restore-design-task.md, phase 5): the text of the sections
 * the old design brought back, grouped as the page shows them. The writer
 * changes words only. What stays as the file has it, whatever the screen
 * sends: how many items each section has, where a link goes, whether a kind
 * of work is open or coming, and which icon a card has (the template's).
 */
import { HOME_SECTION_ITEMS, sectionItems, type HomeCard, type HomeLanding } from '../../scripts/site/homeContent.ts';
import type { SitePageContent } from '../../scripts/site/pageContent.ts';

/** One «- **عنوان:** نص» point; `link` is where its title leads, shown and never taken back. */
export interface HomePointField { title: string; text: string; link?: string }
export interface HomeFields {
  slogan: string; heroSecond: string; heroNote: string;
  facts: { value: string; label: string }[];
  leads: HomeLanding['leads'];
  dashboardNote: string; midcta: string;
  /** The points of the body's first three sections. */
  points: HomePointField[][];
  industries: { title: string; lead: string; items: { name: string; text: string; status?: string; link?: string }[] };
  why: { title: string; lead: string; items: HomeCard[] };
  security: { title: string; lead: string; badges: HomeCard[] };
  pricing: { badge: string; points: string[]; fine: string };
}

const WHOLE_LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;
/** How many of the body's sections are points (the last is a paragraph). */
const POINT_SECTIONS = HOME_SECTION_ITEMS.filter((n) => n > 0).length;

export function homeFieldsOf(page: SitePageContent): HomeFields | undefined {
  const home = page.home;
  if (!home) return undefined;
  return {
    slogan: home.slogan, heroSecond: home.heroSecond, heroNote: home.heroNote,
    facts: home.facts.map((f) => ({ ...f })),
    leads: { ...home.leads },
    dashboardNote: home.dashboardNote, midcta: home.midcta,
    points: page.sections.slice(0, POINT_SECTIONS).map((s) => (sectionItems(s.body) ?? []).map((item) => {
      const link = WHOLE_LINK.exec(item.title);
      return link ? { title: link[1], text: item.text, link: link[2] } : { title: item.title, text: item.text };
    })),
    industries: { title: home.industries.title, lead: home.industries.lead, items: home.industries.items.map((i) => ({ ...i })) },
    why: { title: home.why.title, lead: home.why.lead, items: home.why.items.map((c) => ({ ...c })) },
    security: { title: home.security.title, lead: home.security.lead, badges: home.security.badges.map((c) => ({ ...c })) },
    pricing: { badge: home.pricing.badge, points: [...home.pricing.points], fine: home.pricing.fine },
  };
}

/** One line: a field's text never starts a new point or a new section. */
const line = (v: unknown) => (typeof v === 'string' ? v.replace(/\s*\r?\n\s*/g, ' ').trim() : '');
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * The page with the screen's home fields put into it, or what stops that:
 * a list whose length is not the file's. Links and states come from `current`.
 */
export function applyHomeFields(current: SitePageContent, sections: SitePageContent['sections'], input: unknown): { home: HomeLanding; sections: SitePageContent['sections'] } | { problems: string[] } {
  const now = current.home!;
  const sent = obj(input);
  const problems: string[] = [];
  const same = (name: string, got: unknown[], want: number) => { if (got.length !== want) problems.push(`عدد عناصر «${name}» ثابت (${want})، ما ينضاف عنصر ولا ينحذف من هنا`); };
  const facts = list(sent.facts);
  const points = list(sent.points).map(list);
  const industries = obj(sent.industries);
  const why = obj(sent.why);
  const security = obj(sent.security);
  const pricing = obj(sent.pricing);
  const leads = obj(sent.leads);
  const currentPoints = current.sections.slice(0, POINT_SECTIONS).map((s) => sectionItems(s.body) ?? []);
  same('شريط الحقائق', facts, now.facts.length);
  same('الأنشطة', list(industries.items), now.industries.items.length);
  same('لماذا سين', list(why.items), now.why.items.length);
  same('شارات الأمان', list(security.badges), now.security.badges.length);
  same('نقاط بطاقة السعر', list(pricing.points), now.pricing.points.length);
  if (points.length !== POINT_SECTIONS) problems.push('نقاط الأقسام الثلاثة الأولى ناقصة');
  else currentPoints.forEach((have, i) => same(`نقاط القسم ${i + 1}`, points[i], have.length));
  if (problems.length) return { problems };

  const cards = (rows: unknown[]): HomeCard[] => rows.map((row) => ({ title: line(obj(row).title), text: line(obj(row).text) }));
  const home: HomeLanding = {
    slogan: line(sent.slogan), heroSecond: line(sent.heroSecond), heroNote: line(sent.heroNote),
    facts: facts.map((f) => ({ value: line(obj(f).value), label: line(obj(f).label) })),
    leads: { problem: line(leads.problem), solution: line(leads.solution), how: line(leads.how), faq: line(leads.faq) },
    dashboardNote: line(sent.dashboardNote), midcta: line(sent.midcta),
    industries: {
      title: line(industries.title), lead: line(industries.lead),
      // The state and the link are the file's: a kind of work does not open from a text box.
      items: list(industries.items).map((row, i) => ({ ...now.industries.items[i], name: line(obj(row).name), text: line(obj(row).text) })),
    },
    why: { title: line(why.title), lead: line(why.lead), items: cards(list(why.items)) },
    security: { title: line(security.title), lead: line(security.lead), badges: cards(list(security.badges)) },
    pricing: { badge: line(pricing.badge), points: list(pricing.points).map(line), fine: line(pricing.fine) },
  };
  const rebuilt = sections.map((section, i) => {
    if (i >= POINT_SECTIONS) return section;
    const body = points[i].map((row, j) => {
      const title = line(obj(row).title);
      const link = WHOLE_LINK.exec(currentPoints[i][j].title);
      return `- **${link && title ? `[${title}](${link[2]})` : title}:** ${line(obj(row).text)}`;
    }).join('\n');
    return { heading: section.heading, body };
  });
  return { home, sections: rebuilt };
}

const HOME_NAMES: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  [/^slogan$/, () => 'الواجهة: الشارة فوق العنوان'],
  [/^hero_second$/, () => 'الواجهة: الزر الثاني'],
  [/^hero_note$/, () => 'الواجهة: سطر الطمأنة'],
  [/^facts\[(\d)\]\.value$/, (m) => `شريط الحقائق، الخانة ${m[1]}: الرقم`],
  [/^facts\[(\d)\]\.label$/, (m) => `شريط الحقائق، الخانة ${m[1]}: الوصف`],
  [/^leads\.problem$/, () => 'النص تحت عنوان «المشكلة»'],
  [/^leads\.solution$/, () => 'النص تحت عنوان «الحل»'],
  [/^leads\.how$/, () => 'النص تحت عنوان «كيف نبدأ»'],
  [/^leads\.faq$/, () => 'النص تحت عنوان «أسئلة شائعة»'],
  [/^dashboard_note$/, () => 'السطر تحت شاشة المحل'],
  [/^midcta$/, () => 'الشريط الأوسط'],
  [/^industries\.title$/, () => 'الأنشطة: العنوان'],
  [/^industries\.lead$/, () => 'الأنشطة: النص تحت العنوان'],
  [/^industries\.items\[(\d)\]\.name$/, (m) => `الأنشطة، البطاقة ${m[1]}: الاسم`],
  [/^industries\.items\[(\d)\]\.text$/, (m) => `الأنشطة، البطاقة ${m[1]}: الوصف`],
  [/^why\.title$/, () => 'لماذا سين: العنوان'],
  [/^why\.lead$/, () => 'لماذا سين: النص تحت العنوان'],
  [/^why\.items\[(\d)\]\.title$/, (m) => `لماذا سين، البطاقة ${m[1]}: العنوان`],
  [/^why\.items\[(\d)\]\.text$/, (m) => `لماذا سين، البطاقة ${m[1]}: النص`],
  [/^security\.title$/, () => 'الأمان: العنوان'],
  [/^security\.lead$/, () => 'الأمان: النص تحت العنوان'],
  [/^security\.badges\[(\d)\]\.title$/, (m) => `الأمان، الشارة ${m[1]}: العنوان`],
  [/^security\.badges\[(\d)\]\.text$/, (m) => `الأمان، الشارة ${m[1]}: النص`],
  [/^pricing\.badge$/, () => 'بطاقة السعر: الشارة'],
  [/^pricing\.points\[(\d)\]$/, (m) => `بطاقة السعر: النقطة ${m[1]}`],
  [/^pricing\.fine$/, () => 'بطاقة السعر: السطر الصغير'],
];

/** The build's words for a home field's problem (scripts/site/homeContent.ts), in the writer's; null when it is not one. */
export function homeProblemInArabic(problem: string): string | null {
  let m: RegExpExecArray | null;
  if ((m = /^home: "(.+)" is empty$/.exec(problem))) {
    for (const [pattern, name] of HOME_NAMES) {
      const found = pattern.exec(m[1]);
      if (found) return `خانة «${name(found)}» فاضية`;
    }
    return `خانة «${m[1]}» فاضية`;
  }
  if ((m = /^home: section (\d) needs exactly (\d) points/.exec(problem))) return `القسم ${m[1]}: فيه نقطة بدون عنوان أو بدون نص (نقاطه ${m[2]}، وكل نقطة عنوان ونص)`;
  if ((m = /^home: section (\d) is a paragraph, not a list$/.exec(problem))) return `القسم ${m[1]} فقرة واحدة: ما يبدأ فيه سطر بـ «- »`;
  if ((m = /^home: "(.+)" needs exactly (\d+) \(it has (\d+)\)$/.exec(problem))) return `عدد عناصر «${m[1]}» ثابت (${m[2]})`;
  return null;
}
