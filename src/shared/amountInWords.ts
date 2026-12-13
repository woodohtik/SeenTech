/**
 * seen-b2b-tax-invoice-official-task.md, phase 2 item 4: the invoice's total in
 * Arabic words (tafqeet), with the halalas: «مائة ريال سعودي فقط لا غير».
 *
 * The counted noun follows the number's last two digits: 3 to 10 take the
 * plural (ريالات، آلاف)، 11 to 99 the accusative singular (ريالاً، ألفاً)،
 * and a round hundred the genitive singular (ريال، ألف). A thousands or
 * millions group right before «ريال» stays «ألف»/«مليون» (اثنا عشر ألف ريال),
 * and a dual right before its noun drops its nun (مائتا ريال، ألفا ريال).
 */
type Gender = 'm' | 'f';

const ONES: Record<Gender, string[]> = {
  m: ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'],
  f: ['', 'واحدة', 'اثنتان', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثماني', 'تسع'],
};
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

function belowHundred(n: number, g: Gender): string {
  if (n === 0) return '';
  if (n < 10) return ONES[g][n];
  if (n === 10) return g === 'm' ? 'عشرة' : 'عشر';
  if (n === 11) return g === 'm' ? 'أحد عشر' : 'إحدى عشرة';
  if (n === 12) return g === 'm' ? 'اثنا عشر' : 'اثنتا عشرة';
  if (n < 20) return `${ONES[g][n - 10]} ${g === 'm' ? 'عشر' : 'عشرة'}`;
  const unit = n % 10;
  const tens = TENS[Math.floor(n / 10)];
  if (unit === 0) return tens;
  const unitWord = unit === 1 ? (g === 'm' ? 'واحد' : 'إحدى') : ONES[g][unit];
  return `${unitWord} و${tens}`;
}

function belowThousand(n: number, g: Gender): string {
  // A round 200 is always followed by its noun here (ريال، ألف، مليون): the dual drops its nun.
  if (n === 200) return 'مائتا';
  return [HUNDREDS[Math.floor(n / 100)], belowHundred(n % 100, g)].filter(Boolean).join(' و');
}

function group(count: number, one: string, two: string, plural: string, accusative: string, followed: boolean): string {
  if (count === 1) return one;
  if (count === 2) return followed ? two : two.slice(0, -1); // ألفا ريال، but ألفان وخمسمائة
  const last = count % 100;
  const noun = last >= 3 && last <= 10 ? plural : last >= 11 && followed ? accusative : one;
  return `${belowThousand(count, 'm')} ${noun}`;
}

/** A whole number below a billion, masculine (as counted riyals are). */
function wholeNumber(n: number): string {
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (millions) parts.push(group(millions, 'مليون', 'مليونان', 'ملايين', 'مليوناً', thousands > 0 || rest > 0));
  if (thousands) parts.push(group(thousands, 'ألف', 'ألفان', 'آلاف', 'ألفاً', rest > 0));
  if (rest) parts.push(belowThousand(rest, 'm'));
  return parts.join(' و');
}

function riyals(n: number): string {
  if (n === 0) return 'صفر ريال سعودي';
  if (n === 1) return 'ريال سعودي واحد';
  if (n === 2) return 'ريالان سعوديان';
  const last = n % 100;
  const noun = last >= 3 && last <= 10 ? 'ريالات سعودية' : last >= 11 ? 'ريالاً سعودياً' : 'ريال سعودي';
  return `${n < 1_000_000_000 ? wholeNumber(n) : n.toString()} ${noun}`;
}

function halalas(n: number): string {
  if (n === 1) return 'هللة واحدة';
  if (n === 2) return 'هللتان';
  return `${belowHundred(n, 'f')} ${n <= 10 ? 'هللات' : 'هللة'}`;
}

export function amountInWords(amount: number): string {
  const cents = Math.round(Math.abs(Number(amount) || 0) * 100);
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  const text = fraction ? `${riyals(whole)} و${halalas(fraction)}` : riyals(whole);
  return `${text} فقط لا غير`;
}
