/**
 * The home page's own sections on the «الصفحات» tab
 * (seen-landing-restore-design-task.md, phase 5): the text of what the old
 * design brought back -- the facts bar, the kinds of work, «لماذا سين», the
 * price card, the security badges -- in fields grouped under each section's
 * name. Words only: how many items a section has, where a link goes, whether
 * a kind of work is open, and the icons are fixed (the server keeps the
 * file's, src/server/sitePagesHomeFields.ts), and each group says so.
 */
import React from 'react';
import { FIELD_CLASS } from '../AdminBlogEditor';

export interface HomePoint { title: string; text: string; link?: string }
interface Card { title: string; text: string }
export interface HomeFieldsValue {
  slogan: string; heroSecond: string; heroNote: string;
  facts: { value: string; label: string }[];
  leads: { problem: string; solution: string; how: string; faq: string };
  dashboardNote: string; midcta: string;
  points: HomePoint[][];
  industries: { title: string; lead: string; items: { name: string; text: string; status?: string; link?: string }[] };
  why: { title: string; lead: string; items: Card[] };
  security: { title: string; lead: string; badges: Card[] };
  pricing: { badge: string; points: string[]; fine: string };
}

const LABEL = 'block text-sm font-bold text-content-muted mb-1.5';
const GROUP = 'space-y-4 rounded-2xl border border-border p-5';
const LEGEND = 'px-2 text-sm font-bold text-content-muted';
const FIXED = 'text-sm text-content-muted';
const ROW = 'grid grid-cols-1 main-720:grid-cols-2 gap-4';
const LEAD_OF = ['problem', 'solution', 'how'] as const;
const STATE: Record<string, string> = { available: 'متاح الآن', soon: 'قريباً' };

function Box({ id, label, value, onChange, rows }: { id: string; label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>{label}</label>
      {rows
        ? <textarea id={id} className={FIELD_CLASS} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} type="text" className={FIELD_CLASS} value={value} onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

/** A link as a person reads it; one that does not decode is shown as the file has it. */
const shown = (link: string) => { try { return decodeURI(link); } catch { return link; } };
const at = <T,>(list: T[], index: number, patch: Partial<T>) => list.map((row, i) => (i === index ? { ...row, ...patch } : row));

/** Under one of the first three sections' heading: the line under it, and its points. */
export function HomeSectionPoints({ index, value, onChange }: { index: number; value: HomeFieldsValue; onChange: (next: HomeFieldsValue) => void }): React.JSX.Element {
  const lead = LEAD_OF[index];
  const setPoint = (j: number, patch: Partial<HomePoint>) => onChange({ ...value, points: value.points.map((list, i) => (i === index ? at(list, j, patch) : list)) });
  return (
    <div className="space-y-4" data-testid={`home-points-${index + 1}`}>
      <Box id={`home-lead-${lead}`} label="النص تحت العنوان" value={value.leads[lead]} onChange={(v) => onChange({ ...value, leads: { ...value.leads, [lead]: v } })} />
      {(value.points[index] ?? []).map((point, j) => (
        <div key={j} className={ROW}>
          <Box id={`home-point-${index + 1}-${j + 1}-title`} label={`النقطة ${j + 1}: العنوان`} value={point.title} onChange={(v) => setPoint(j, { title: v })} />
          <Box id={`home-point-${index + 1}-${j + 1}-text`} label={`النقطة ${j + 1}: النص`} value={point.text} onChange={(v) => setPoint(j, { text: v })} />
          {point.link && <p className={`${FIXED} main-720:col-span-2`}>عنوان هذي النقطة رابط يفتح <span dir="rtl" className="font-bold break-all">{shown(point.link)}</span> (الرابط ثابت).</p>}
        </div>
      ))}
      <p className={FIXED}>عدد النقاط ثابت ({(value.points[index] ?? []).length})، والأيقونات ثابتة.</p>
    </div>
  );
}

export default function HomePageFields({ value, onChange }: { value: HomeFieldsValue; onChange: (next: HomeFieldsValue) => void }): React.JSX.Element {
  const set = (patch: Partial<HomeFieldsValue>) => onChange({ ...value, ...patch });
  const cards = (key: 'why' | 'security', listKey: 'items' | 'badges', name: string) => {
    const group = value[key] as HomeFieldsValue['why'] & HomeFieldsValue['security'];
    const list = group[listKey];
    return list.map((card, i) => (
      <div key={i} className={ROW}>
        <Box id={`home-${key}-${i + 1}-title`} label={`${name} ${i + 1}: العنوان`} value={card.title} onChange={(v) => set({ [key]: { ...group, [listKey]: at(list, i, { title: v }) } })} />
        <Box id={`home-${key}-${i + 1}-text`} label={`${name} ${i + 1}: النص`} value={card.text} onChange={(v) => set({ [key]: { ...group, [listKey]: at(list, i, { text: v }) } })} />
      </div>
    ));
  };
  return (
    <section className="space-y-4" aria-labelledby="site-page-home" data-testid="home-page-fields">
      <h3 id="site-page-home" className="text-xl font-black text-content">أقسام الرئيسية</h3>
      <p className={FIXED}>تعدّل النصوص فقط. عدد العناصر في كل قسم، والروابط، وحالة كل نشاط (متاح أو قريباً)، والأيقونات ثابتة وما تتغيّر من هنا.</p>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>الواجهة</legend>
        <Box id="home-slogan" label="الشارة فوق العنوان" value={value.slogan} onChange={(v) => set({ slogan: v })} />
        <Box id="home-hero-second" label="الزر الثاني (ينزل لشاشة المحل)" value={value.heroSecond} onChange={(v) => set({ heroSecond: v })} />
        <Box id="home-hero-note" label="سطر الطمأنة تحت الأزرار (**بين نجمتين** يطلع عريض)" value={value.heroNote} onChange={(v) => set({ heroNote: v })} />
      </fieldset>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>شريط الحقائق</legend>
        {value.facts.map((fact, i) => (
          <div key={i} className={ROW}>
            <Box id={`home-fact-${i + 1}-value`} label={`الخانة ${i + 1}: الرقم`} value={fact.value} onChange={(v) => set({ facts: at(value.facts, i, { value: v }) })} />
            <Box id={`home-fact-${i + 1}-label`} label={`الخانة ${i + 1}: الوصف`} value={fact.label} onChange={(v) => set({ facts: at(value.facts, i, { label: v }) })} />
          </div>
        ))}
        <p className={FIXED}>أربع خانات. السعر المكتوب هنا لازم يكون السعر المعتمد.</p>
      </fieldset>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>شاشة المحل والشريط الأوسط</legend>
        <Box id="home-dashboard-note" label="السطر تحت شاشة المحل" value={value.dashboardNote} onChange={(v) => set({ dashboardNote: v })} />
        <Box id="home-midcta" label="نص الشريط الأوسط" value={value.midcta} onChange={(v) => set({ midcta: v })} />
        <p className={FIXED}>شاشة المحل رسم توضيحي ثابت، وأرقامها ما تتعدّل من هنا.</p>
      </fieldset>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>الأنشطة</legend>
        <Box id="home-industries-title" label="العنوان" value={value.industries.title} onChange={(v) => set({ industries: { ...value.industries, title: v } })} />
        <Box id="home-industries-lead" label="النص تحت العنوان" value={value.industries.lead} onChange={(v) => set({ industries: { ...value.industries, lead: v } })} />
        {value.industries.items.map((item, i) => (
          <div key={i} className={ROW}>
            <Box id={`home-industry-${i + 1}-name`} label={`البطاقة ${i + 1}: الاسم`} value={item.name} onChange={(v) => set({ industries: { ...value.industries, items: at(value.industries.items, i, { name: v }) } })} />
            <Box id={`home-industry-${i + 1}-text`} label={`البطاقة ${i + 1}: الوصف`} value={item.text} onChange={(v) => set({ industries: { ...value.industries, items: at(value.industries.items, i, { text: v }) } })} />
            <p className={`${FIXED} main-720:col-span-2`} data-testid={`home-industry-${i + 1}-fixed`}>
              الحالة: <span className="font-bold">{STATE[item.status ?? ''] ?? item.status}</span>
              {' · '}
              {item.link ? <>تفتح <span dir="rtl" className="font-bold break-all">{shown(item.link)}</span></> : 'بدون رابط'}
              {' (ثابت)'}
            </p>
          </div>
        ))}
      </fieldset>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>لماذا سين</legend>
        <Box id="home-why-title" label="العنوان" value={value.why.title} onChange={(v) => set({ why: { ...value.why, title: v } })} />
        <Box id="home-why-lead" label="النص تحت العنوان" value={value.why.lead} onChange={(v) => set({ why: { ...value.why, lead: v } })} />
        {cards('why', 'items', 'البطاقة')}
      </fieldset>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>بطاقة السعر</legend>
        <Box id="home-pricing-badge" label="الشارة تحت السعر" value={value.pricing.badge} onChange={(v) => set({ pricing: { ...value.pricing, badge: v } })} />
        {value.pricing.points.map((point, i) => (
          <Box key={i} id={`home-pricing-point-${i + 1}`} label={`النقطة ${i + 1}`} value={point} onChange={(v) => set({ pricing: { ...value.pricing, points: value.pricing.points.map((p, j) => (j === i ? v : p)) } })} />
        ))}
        <Box id="home-pricing-fine" label="السطر الصغير تحت الزر" value={value.pricing.fine} onChange={(v) => set({ pricing: { ...value.pricing, fine: v } })} />
        <p className={FIXED}>الرقم الكبير في البطاقة هو السعر المعتمد وما يتعدّل من هنا، ورابط «تفاصيل الأسعار» ثابت.</p>
      </fieldset>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>الأمان</legend>
        <Box id="home-security-title" label="العنوان" value={value.security.title} onChange={(v) => set({ security: { ...value.security, title: v } })} />
        <Box id="home-security-lead" label="النص تحت العنوان" rows={2} value={value.security.lead} onChange={(v) => set({ security: { ...value.security, lead: v } })} />
        {cards('security', 'badges', 'الشارة')}
      </fieldset>

      <fieldset className={GROUP}>
        <legend className={LEGEND}>الأسئلة الشائعة</legend>
        <Box id="home-lead-faq" label="النص تحت العنوان" value={value.leads.faq} onChange={(v) => set({ leads: { ...value.leads, faq: v } })} />
      </fieldset>
    </section>
  );
}
