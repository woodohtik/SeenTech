import { SITE_PAGES } from './clusterLinks';

/**
 * What only the home page has (seen-landing-restore-design-task.md, phase 2):
 * the text of the sections the old design brought back -- the facts bar, the
 * kinds of work, «لماذا سين», the price card, the security badges -- kept in
 * the head of content/pages/home.md beside the SEO text, which is the body's
 * four «## » sections and does not move. How many of each there are is fixed:
 * the design has a place for exactly that many. A field left empty stops the
 * build, by name.
 */
export interface HomeFact { value: string; label: string }
export interface HomeCard { title: string; text: string }
export interface HomeIndustry { name: string; text: string; status: 'available' | 'soon'; link?: string }
export interface HomeLanding {
  slogan: string; heroSecond: string; heroNote: string;
  facts: HomeFact[];
  leads: { problem: string; solution: string; how: string; faq: string };
  dashboardNote: string; midcta: string;
  industries: { title: string; lead: string; items: HomeIndustry[] };
  why: { title: string; lead: string; items: HomeCard[] };
  security: { title: string; lead: string; badges: HomeCard[] };
  pricing: { badge: string; points: string[]; fine: string };
}

/** How many the design shows of each list. */
export const HOME_COUNTS = { facts: 4, industries: 5, why: 6, badges: 4, points: 4 } as const;
/** How many «- **عنوان:** نص» points each of the body's sections holds; the last is a paragraph. */
export const HOME_SECTION_ITEMS = [4, 6, 3, 0] as const;
/** The head's keys, in the order they are written back. */
const HEAD_KEYS = ['slogan', 'hero_second', 'hero_note', 'facts', 'leads', 'dashboard_note', 'midcta', 'industries', 'why', 'security', 'pricing'] as const;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const cards = (v: unknown): HomeCard[] => list(v).map((c) => ({ title: str(obj(c).title), text: str(obj(c).text) }));

/** The home page's own fields from the file's head; null when the head has none of them. */
export function parseHome(data: Record<string, unknown>): HomeLanding | null {
  if (!HEAD_KEYS.some((key) => data[key] !== undefined)) return null;
  const leads = obj(data.leads);
  const industries = obj(data.industries);
  const why = obj(data.why);
  const security = obj(data.security);
  const pricing = obj(data.pricing);
  return {
    slogan: str(data.slogan), heroSecond: str(data.hero_second), heroNote: str(data.hero_note),
    facts: list(data.facts).map((f) => ({ value: str(obj(f).value), label: str(obj(f).label) })),
    leads: { problem: str(leads.problem), solution: str(leads.solution), how: str(leads.how), faq: str(leads.faq) },
    dashboardNote: str(data.dashboard_note), midcta: str(data.midcta),
    industries: {
      title: str(industries.title), lead: str(industries.lead),
      items: list(industries.items).map((raw) => {
        const i = obj(raw);
        return { name: str(i.name), text: str(i.text), status: str(i.status) as HomeIndustry['status'], ...(str(i.link) ? { link: str(i.link) } : {}) };
      }),
    },
    why: { title: str(why.title), lead: str(why.lead), items: cards(why.items) },
    security: { title: str(security.title), lead: str(security.lead), badges: cards(security.badges) },
    pricing: { badge: str(pricing.badge), points: list(pricing.points).map(str), fine: str(pricing.fine) },
  };
}

/** The same fields as the file's head holds them. */
export function serializeHome(h: HomeLanding): Record<string, unknown> {
  return {
    slogan: h.slogan, hero_second: h.heroSecond, hero_note: h.heroNote,
    facts: h.facts.map((f) => ({ value: f.value, label: f.label })),
    leads: { ...h.leads },
    dashboard_note: h.dashboardNote, midcta: h.midcta,
    industries: { title: h.industries.title, lead: h.industries.lead, items: h.industries.items.map((i) => ({ name: i.name, text: i.text, status: i.status, ...(i.link ? { link: i.link } : {}) })) },
    why: { title: h.why.title, lead: h.why.lead, items: h.why.items.map((c) => ({ ...c })) },
    security: { title: h.security.title, lead: h.security.lead, badges: h.security.badges.map((c) => ({ ...c })) },
    pricing: { badge: h.pricing.badge, points: [...h.pricing.points], fine: h.pricing.fine },
  };
}

/** Every text of these fields a visitor reads, each with the name the build uses for it. */
export function homeFields(h: HomeLanding): Array<[name: string, text: string]> {
  return [
    ['slogan', h.slogan], ['hero_second', h.heroSecond], ['hero_note', h.heroNote],
    ...h.facts.flatMap((f, i): Array<[string, string]> => [[`facts[${i + 1}].value`, f.value], [`facts[${i + 1}].label`, f.label]]),
    ['leads.problem', h.leads.problem], ['leads.solution', h.leads.solution], ['leads.how', h.leads.how], ['leads.faq', h.leads.faq],
    ['dashboard_note', h.dashboardNote], ['midcta', h.midcta],
    ['industries.title', h.industries.title], ['industries.lead', h.industries.lead],
    ...h.industries.items.flatMap((x, i): Array<[string, string]> => [[`industries.items[${i + 1}].name`, x.name], [`industries.items[${i + 1}].text`, x.text]]),
    ['why.title', h.why.title], ['why.lead', h.why.lead],
    ...h.why.items.flatMap((x, i): Array<[string, string]> => [[`why.items[${i + 1}].title`, x.title], [`why.items[${i + 1}].text`, x.text]]),
    ['security.title', h.security.title], ['security.lead', h.security.lead],
    ...h.security.badges.flatMap((x, i): Array<[string, string]> => [[`security.badges[${i + 1}].title`, x.title], [`security.badges[${i + 1}].text`, x.text]]),
    ['pricing.badge', h.pricing.badge],
    ...h.pricing.points.map((x, i): [string, string] => [`pricing.points[${i + 1}]`, x]),
    ['pricing.fine', h.pricing.fine],
  ];
}

/** One «- **عنوان:** نص» point of a section; the title may be a link. */
export interface SectionItem { title: string; text: string }

/** A section's points, or null when a line of it is not a point with its title. */
export function sectionItems(body: string): SectionItem[] | null {
  const items: SectionItem[] = [];
  for (const line of body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = /^[-*]\s+\*\*(.+?):\*\*\s+(.+)$/.exec(line);
    if (!m) return null;
    items.push({ title: m[1].trim(), text: m[2].trim() });
  }
  return items;
}

const count = (problems: string[], name: string, have: number, want: number) => {
  if (have !== want) problems.push(`home: "${name}" needs exactly ${want} (it has ${have})`);
};

/** What is wrong with the home page's own fields and its sections' shape; empty when it may be built. */
export function checkHome(home: HomeLanding | undefined, sections: ReadonlyArray<{ body: string }>): string[] {
  if (!home) return ['home: the head has none of the home page\'s fields (slogan, facts, industries, why, security, pricing)'];
  const problems: string[] = [];
  count(problems, 'facts', home.facts.length, HOME_COUNTS.facts);
  count(problems, 'industries.items', home.industries.items.length, HOME_COUNTS.industries);
  count(problems, 'why.items', home.why.items.length, HOME_COUNTS.why);
  count(problems, 'security.badges', home.security.badges.length, HOME_COUNTS.badges);
  count(problems, 'pricing.points', home.pricing.points.length, HOME_COUNTS.points);
  for (const [name, text] of homeFields(home)) if (!text) problems.push(`home: "${name}" is empty`);
  const paths = new Set<string>(Object.values(SITE_PAGES).map((p) => p.path));
  home.industries.items.forEach((item, i) => {
    if (item.status !== 'available' && item.status !== 'soon') problems.push(`home: "industries.items[${i + 1}].status" is "available" or "soon"`);
    if (item.link !== undefined && !paths.has(item.link)) problems.push(`home: "industries.items[${i + 1}].link" is not one of the site's pages`);
  });
  count(problems, 'sections', sections.length, HOME_SECTION_ITEMS.length);
  HOME_SECTION_ITEMS.forEach((want, i) => {
    const body = sections[i]?.body;
    if (body === undefined) return;
    const items = sectionItems(body);
    if (want === 0) {
      if (/^\s*[-*]\s/m.test(body)) problems.push(`home: section ${i + 1} is a paragraph, not a list`);
    } else if (!items || items.length !== want) {
      problems.push(`home: section ${i + 1} needs exactly ${want} points, each written «- **title:** text»`);
    }
  });
  return problems;
}
