import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOME_COUNTS, homeFields, sectionItems } from './homeContent';
import { BANNED_PHRASES, checkSitePage, parseSitePage, serializeSitePage } from './pageContent';

// seen-landing-restore-design-task.md, phase 2: the old design's sections are
// back, their text in the head of content/pages/home.md; the SEO text (the
// H1, the four sections, the five questions) is where it was and as it was.
const RAW = readFileSync('content/pages/home.md', 'utf8');
const home = () => parseSitePage('home.md', RAW);
const problems = (change: (p: ReturnType<typeof home>) => void) => {
  const p = home();
  change(p);
  return checkSitePage(p, new Set()).join('\n');
};

describe('content/pages/home.md', () => {
  it('the SEO text did not move: the H1, the opening line, the four headings in their order, the five questions', () => {
    const p = home();
    // seen-clothing-direction-task.md, phases 3 and 4: clothing shops, made to measure and ready-made; training online.
    expect(p.h1).toBe('نظام إدارة محلات الملابس والخياطة في السعودية');
    expect(p.title).toBe('نظام إدارة محلات الملابس والخياطة | سين');
    expect(p.subtitle).toBe('كل طلب بمقاسه وتفصيله وموعده ومرحلته، يشوفه صاحب المحل والكاشير والخياط.');
    expect(p.sections.map((s) => s.heading)).toEqual(['وين يضيع الشغل في محل الخياطة؟', 'ايش يسوي سين في محلك؟', 'كيف نبدأ معك؟', 'كم سعر سين؟']);
    expect(p.faq.slice(0, 5).map((f) => f.q)).toEqual(['هل سين مربوط بزاتكا؟', 'كيف يكون التدريب؟', 'هل أقدر أجرب قبل ما أدفع؟', 'وين تشتغلون؟', 'هل بياناتي محفوظة؟']);
    expect(p.faq[5].q).toBe('أنا ما أفهم بالأنظمة، صعب علي؟');
    expect(p.sections[3].body).toBe('اشتراك سنوي يشمل ربط زاتكا والتجهيز والتدريب أونلاين. السعر 999 ريال بالسنة لأول 10 محلات، واللي يشترك يثبت سعره.');
  });

  it('every sentence the sections had is still in them: the points only took a title', () => {
    const p = home();
    const text = p.sections.map((s) => s.body).join('\n');
    for (const sentence of [
      'ورقة مقاس تتبدل، والثوب ينقص على مقاس زبون ثاني.', 'ثوب ينعاد، والمحل يدفع القماش مرتين.',
      'موعد تسليم محد تابعه، لين يتصل الزبون ويسأل «ثوبي جاهز؟».', 'الموظفين تركوا النظام القديم، ورجع الكل للدفتر.',
      'تنكتب مرة وحدة، وتطلع له في الطلب الجاي.', '[مراحل الطلب من القص للتسليم](/mens-tailoring-software)', '[فوترة زاتكا المرحلة الثانية](/zatca-e-invoicing)',
      'تجربة 14 يوم على طلبات محلك', 'نساعدك تجهز النظام وتدخل طلباتك المفتوحة، ونزورك إذا احتجت.', 'في اليوم 7 و14 و30. وبعد الدفع لك ضمان استرجاع 30 يوم.',
    ]) expect(text).toContain(sentence);
    expect(p.sections.slice(0, 3).map((s) => sectionItems(s.body)!.length)).toEqual([4, 6, 3]);
    expect(sectionItems(p.sections[0].body)!.map((i) => i.title)).toEqual(['ورقة المقاس تتبدل', 'الثوب ينعاد', 'الموعد محد تابعه', 'الرجوع للدفتر']);
    expect(sectionItems(p.sections[2].body)!.map((i) => i.title)).toEqual(['تجربة 14 يوم على طلبات محلك', 'ندربك أونلاين', 'نتابع معك']);
  });

  it('the sections that came back have their text, as many of each as the design shows', () => {
    const h = home().home!;
    expect(h.slogan).toBe('من الفوضى إلى الوضوح');
    expect(h.facts.map((f) => f.value)).toEqual(['14 يوم', '999 ريال', 'أونلاين', '30 يوم']);
    expect(h.industries.items.map((i) => [i.name, i.status, i.link])).toEqual([
      ['خياطة رجالية', 'available', '/mens-tailoring-software'], ['خياطة نسائية', 'available', '/womens-tailoring-software'], ['ملابس جاهزة', 'available', '/ready-made-clothing-software'],
      ['محلات الأقمشة', 'soon', undefined], ['ملابس متخصصة', 'soon', undefined],
    ]);
    expect(h.why.items.map((i) => i.title)).toEqual(['متخصص للتفصيل', 'تابع من جوالك', 'عربي وبسيط', 'مربوط مع زاتكا', 'ندربك أونلاين', 'مبني بالشراكة معك']);
    expect(h.security.badges.map((b) => b.title)).toEqual(['اتصال مشفّر', 'بيانات معزولة', 'مربوط مع زاتكا', 'صلاحيات لكل موظف']);
    expect([h.facts.length, h.industries.items.length, h.why.items.length, h.security.badges.length, h.pricing.points.length])
      .toEqual([HOME_COUNTS.facts, HOME_COUNTS.industries, HOME_COUNTS.why, HOME_COUNTS.badges, HOME_COUNTS.points]);
    expect(checkSitePage(home(), new Set())).toEqual([]);
  });

  it('written back and read again, it is the same page', () => {
    const p = home();
    expect(parseSitePage(p.file, serializeSitePage(p))).toEqual(p);
  });

  it('none of what the old page claimed is in it, in the file or in any field', () => {
    for (const phrase of BANNED_PHRASES) expect(RAW, phrase).not.toContain(phrase);
    // The old page's four figures had no source.
    expect(RAW).not.toMatch(/\d\s*%|%\s*\d/);
  });
});

describe('the build refuses a home page that', () => {
  it.each([
    ['has an empty field, by its name', (p: any) => { p.home.why.items[2].text = ''; }, /"why\.items\[3\]\.text" is empty/],
    ['has an empty slogan', (p: any) => { p.home.slogan = ' '.trim(); }, /"slogan" is empty/],
    ['lost a fact', (p: any) => { p.home.facts.pop(); }, /"facts" needs exactly 4 \(it has 3\)/],
    ['gained a sixth kind of work', (p: any) => { p.home.industries.items.push({ name: 'x', text: 'y', status: 'soon' }); }, /"industries\.items" needs exactly 5/],
    ['links a kind of work to a page that is not the site\'s', (p: any) => { p.home.industries.items[3].link = '/صفحة-ما-لها-وجود'; }, /industries\.items\[4\]\.link/],
    ['gives a kind of work a state that is not one of the two', (p: any) => { p.home.industries.items[0].status = 'beta'; }, /industries\.items\[1\]\.status/],
    ['has none of its fields', (p: any) => { delete p.home; }, /none of the home page's fields/],
    ['turned a section\'s points back into a paragraph', (p: any) => { p.sections[2].body = 'فقرة بدون نقاط.'; }, /section 3 needs exactly 3 points/],
    ['has a point without its title', (p: any) => { p.sections[0].body = p.sections[0].body.replace('**ورقة المقاس تتبدل:** ', ''); }, /section 1 needs exactly 4 points/],
    ['lost a point', (p: any) => { p.sections[1].body = p.sections[1].body.split('\n').slice(1).join('\n'); }, /section 2 needs exactly 6 points/],
    ['made the price section a list', (p: any) => { p.sections[3].body = '- **السعر:** 999 ريال'; }, /section 4 is a paragraph/],
    ['states another price in a new field', (p: any) => { p.home.facts[1].value = '1,200 ريال'; }, /1,200/],
    ...['24/7', 'نسخ احتياطي', 'متوافق مع PDPL', 'تشفير كامل', 'متوافق مع زاتكا', 'جاهز لزاتكا', '+60%', 'seen.sa', 'سين لتقنية المعلومات']
      .map((phrase): [string, (p: any) => void, RegExp] => [`says «${phrase}» in a new field`, (p) => { p.home.security.badges[0].text = `دعم ${phrase} لمحلك`; }, /may not be written on a page/]),
  ])('%s', (_label, change, message) => {
    expect(problems(change)).toMatch(message);
  });

  it('and a page that is not the home page may not have these fields', () => {
    const p = home();
    Object.assign(p, { path: '/tailoring-software-riyadh', file: 'tailoring-software-riyadh.md', kind: 'landing' });
    expect(checkSitePage(p, new Set()).join('\n')).toMatch(/only the home page has the home fields/);
  });

  it('names every text of the new fields, so none escapes the checks', () => {
    const names = homeFields(home().home!).map(([name]) => name);
    expect(names).toHaveLength(3 + 8 + 4 + 2 + 2 + 10 + 2 + 12 + 2 + 8 + 1 + 4 + 1);
    expect(new Set(names).size).toBe(names.length);
  });
});
