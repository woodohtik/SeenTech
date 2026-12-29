// seen-salem-employee-task.md, «المصطلحات»: the words the shop uses, from the
// «المصطلحات» tab of the team sheet (22 December). One place, so the chat, the
// ready texts and later WhatsApp say the same thing.

type Scope = 'all' | 'tailoring' | 'mens';

export interface SalemTerm { say: string; insteadOf: string; scope: Scope }

export const SALEM_TERMS: SalemTerm[] = [
  { say: 'زبون', insteadOf: 'عميل', scope: 'all' },
  { say: 'إنش', insteadOf: 'بوصة', scope: 'all' },
  { say: 'كرمشة', insteadOf: 'تجعد', scope: 'all' },
  { say: 'العربون', insteadOf: 'الدفعة المقدمة', scope: 'tailoring' },
  { say: 'طاقة', insteadOf: 'لفة قماش', scope: 'tailoring' },
  { say: 'كرت الشغل', insteadOf: 'ورقة أمر العمل', scope: 'tailoring' },
  { say: 'قماش من برة', insteadOf: 'قماش العميل', scope: 'tailoring' },
  { say: 'مسبل', insteadOf: 'أطول من اللازم', scope: 'tailoring' },
  { say: 'الحشوة', insteadOf: 'البطانة', scope: 'tailoring' },
  { say: 'المعلم', insteadOf: 'الخياط الرئيسي', scope: 'mens' },
  { say: 'القصاص', insteadOf: 'موظف القص', scope: 'mens' },
];

const MENS_AS_IS = 'القلاب والكبك والمخفي والسديري وميلان الكتف تبقى بأسمائها.';
const FABRIC_GRADES = 'درجات القماش: واقف ونص واقف وربع واقف وطايح.';
const MENS_UNDERSTOOD = 'تفهم ولا تبدأ فيها: هنش يعني إنش، ودشداشة وكندورة يعني ثوب، والتخاليص، والباترون، والمكبس، والدبل.';
const MENS_CHECK_FIRST = 'الجبزور والمبروم والقيطان تفهمها، ولا تستعملها إلا لو الموظف كتبها قبلك.';

function scopesFor(vertical: string): Set<Scope> {
  if (vertical === 'ready_made') return new Set(['all']);
  if (vertical === 'mens_tailoring') return new Set(['all', 'tailoring', 'mens']);
  return new Set(['all', 'tailoring']);
}

/** The terms part of Salem's instructions for this shop's activity. */
export function salemTermsBlock(vertical: string | null | undefined): string {
  const v = vertical || 'mens_tailoring';
  const scopes = scopesFor(v);
  const pairs = SALEM_TERMS.filter((t) => scopes.has(t.scope)).map((t) => `${t.say} بدل ${t.insteadOf}`).join('، ');
  const lines = [`مصطلحات المحل، قلها هي: ${pairs}.`];
  if (scopes.has('tailoring')) lines.push(FABRIC_GRADES);
  if (scopes.has('mens')) lines.push(MENS_AS_IS, MENS_UNDERSTOOD, MENS_CHECK_FIRST);
  else lines.push('لا تقول معلم ولا قصاص في هذا المحل، استعمل كلمات مراحله.');
  lines.push('أسماء الشاشات ما تتغير: لما تدل على مكان قل اسمه مثل ما هو مكتوب في النظام، مثل العملاء.');
  return lines.join('\n');
}
