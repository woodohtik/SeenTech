import { test, expect } from 'vitest';
import { firstParsedNumber, parseArabicNumber } from './parseArabicNumber';

test.each([
  ['40', 40],                          // browser already gave digits
  ['٤٠', 40],                          // Arabic-Indic digits
  ['أربعون', 40],
  ['أربعين', 40],                      // spoken accusative form, same value
  ['خمسة وأربعين', 45],
  ['واحد وعشرون', 21],
  ['مئة', 100],
  ['مئة وخمسة', 105],
  ['مئتان', 200],
  ['ثلاثمئة', 300],
  ['صفر', 0],
  ['٤٥٫٥', 45.5],                      // Arabic-Indic digits + Arabic decimal separator
])('parses %s as %d', (input, expected) => {
  expect(parseArabicNumber(input)).toBe(expected);
});

test.each(['', 'كلام غير مفهوم', 'xyz', '12 كيلو'])('returns null for unparseable input %s', (input) => {
  expect(parseArabicNumber(input)).toBeNull();
});

// Speech recognition sometimes adds/drops/swaps a single letter -- these
// should still resolve to the closest number word rather than failing.
test.each([
  ['اربعيين', 40],   // "أربعين" (40) with an extra ي
  ['اربغين', 40],    // "أربعين" (40) with ع misheard as غ
  ['تسعيين', 90],    // "تسعين" (90) with an extra ي
  ['مانين', 80],     // "ثمانين" (80) missing the ث
])('fuzzy-resolves %s to %d despite a one-letter speech-recognition error', (input, expected) => {
  expect(parseArabicNumber(input)).toBe(expected);
});

test('does not fuzzy-resolve input that is too far from any number word', () => {
  expect(parseArabicNumber('بيت')).toBeNull();
});

test.each([
  ['أربعين ونص', 40.5],
  ['أربعين وربع', 40.25],
  ['أربعين وثلاثة أرباع', 40.75],
  ['نص', 0.5],
  ['نصف', 0.5],
  ['ربع', 0.25],
  ['ثلاثة أرباع', 0.75],
  ['خمسة وأربعين ونص', 45.5],
  ['مئة ونص', 100.5],
])('parses the spoken fraction in %s as %d', (input, expected) => {
  expect(parseArabicNumber(input)).toBe(expected);
});

// seen-measurements-basic-advanced-task.md 6: spoken fractions become quarters.
test.each([
  ['عشرين ونص', 20.5],
  ['عشرين وربع', 20.25],
  ['عشرين وثلاثة أرباع', 20.75],
  ['عشرين وثلاث أرباع', 20.75],
  ['عشرين و ثلاث ارباع', 20.75],
])('spoken quarter: %s is %s', (text, value) => {
  expect(parseArabicNumber(text)).toBe(value);
});

// seen-voice-measure-fractions-task.md: Chrome writes a spoken number as digits more often than as words
// («57 ونص»), and the parser knew a fraction only after number WORDS. The task's own table, line for line:
// every row but the last three came back null.
test.each([
  ['57 ونص', 57.5],
  ['57 و نص', 57.5],
  ['57 و نصف', 57.5],
  ['57 وربع', 57.25],
  ['57 وثلاثة أرباع', 57.75],
  ['57 وثلاث ارباع', 57.75],
  ['57 و ثلاثة ارباع', 57.75],
  ['٥٧ ونص', 57.5],
  ['٥٧ وربع', 57.25],
  ['57 الا ربع', 56.75],
  ['سبعة وخمسين إلا ربع', 56.75],
  ['57 انش ونص', 57.5],
  ['57 ونس', 57.5],
  ['24½', 24.5],
  ['57,5', 57.5],
  ['24 ونُص', 24.5],
  ['سبعة وخمسين ونص', 57.5],
  ['57.5', 57.5],
  ['٥٧٫٥', 57.5],
])('what the browser writes: «%s» is %s', (text, value) => {
  expect(parseArabicNumber(text)).toBe(value);
});

// Phase 1, item 7, and decision 2 (a quarter is the finest step): anything else asks again. No guess.
test.each([
  '57 وثلث',          // a third is not a step the shop measures in
  '57 وثمن',
  'ونص 57',           // the fraction comes last
  '57 كيلو',
  '57.5 ونص',         // a written fraction and a spoken one
  '57,5 وربع',
  'ربع ونص',
  '57 وخمسين',        // written digits take a fraction after them, never number words
  'خمسين 7',
  '50 7',
  '57 ونص وربع',
  '57 ونص إلا ربع',   // «إلا ربع» stands alone
  '57.5 إلا ربع',
  'إلا ربع',
  'صفر إلا ربع',
  '57 إلا نص',        // decision 1 is «إلا ربع» only
  '57 إلا ثلث',
  '.5',
  '2/4',
  // A third or an eighth one letter away from a number word («تلت» from «تلات», «ثلثين» from «ثلاثين»):
  // «خمسين وتلت» is fifty and a third, never 53.
  'خمسين وتلت',
  'خمسين وثلث',
  'خمسة وتلتين',
  'خمسة وثلثين',
  'خمسين وثمن',
  'تلت',
  'ثلثين',
])('asks again for «%s»', (text) => {
  expect(parseArabicNumber(text)).toBeNull();
});

test.each([
  ['57 ونصف', 57.5],
  ['۵۷ ونص', 57.5],                // Persian digits
  ['57 و3 ارباع', 57.75],
  ['57 و 3 ارباع', 57.75],
  ['57 و٣ أرباع', 57.75],
  ['57 وتلات ارباع', 57.75],
  ['57 وتلاتة ارباع', 57.75],
  ['57 ½', 57.5],
  ['57¼', 57.25],
  ['57 ¾', 57.75],
  ['57 و½', 57.5],
  ['57 1/2', 57.5],
  ['57 و 1/4', 57.25],
  ['57 3/4', 57.75],
  ['57 إلا ربع', 56.75],
  ['57 إلا الربع', 56.75],
  ['مئة وأربعين إلا ربع', 139.75],
  ['١٤٠ ونص', 140.5],
  ['٥٧٫٥', 57.5],
  ['57٫5', 57.5],
])('a fraction in every way it is written: «%s» is %s', (text, value) => {
  expect(parseArabicNumber(text)).toBe(value);
});

// A word of the unit changes nothing of the number (decision 3: the same in a shop that measures in centimetres).
test.each([
  ['57 انش', 57], ['57 إنش ونص', 57.5], ['57 انج وربع', 57.25], ['57 بوصة', 57], ['57 بوصات ونص', 57.5],
  ['140 سانتي ونص', 140.5], ['140 سنتي', 140], ['140 سم ونص', 140.5], ['140 سنتيمتر', 140],
  ['سبعة وخمسين انش ونص', 57.5], ['مئة وأربعين سم', 140],
])('the unit is dropped: «%s» is %s', (text, value) => {
  expect(parseArabicNumber(text)).toBe(value);
});

test.each(['انش', 'سم', 'انش سم'])('a unit alone is not a number: «%s»', (text) => {
  expect(parseArabicNumber(text)).toBeNull();
});

// Not every tailor says the ث.
test.each([
  ['تلاتة', 3], ['تلات', 3], ['تلاتين', 30], ['تمانية', 8], ['تمانين', 80], ['تلتمية', 300],
  ['تلاتة وتلاتين', 33], ['تمانية وخمسين ونص', 58.5], ['تلتمية وتلاتة', 303],
])('a number as it is said without the ث: «%s» is %s', (text, value) => {
  expect(parseArabicNumber(text)).toBe(value);
});

// The marks a recognizer adds around what was said.
test.each([
  ['57 ونص.', 57.5], ['57 ونص،', 57.5], ['«57 ونص»', 57.5], ['  57   ونص  ', 57.5], ['57 ونص؟', 57.5],
])('marks at the two ends are dropped: «%s» is %s', (text, value) => {
  expect(parseArabicNumber(text)).toBe(value);
});

// Phase 2: the recognizer gives several readings of one utterance; the first that is a number is the one.
test('the first reading that is a number is taken, in the order given', () => {
  expect(firstParsedNumber(['سبعة وخمسين ونسخة', '57 ونص', '57 وربع'])).toBe(57.5);
  expect(firstParsedNumber(['57 وربع', '57 ونص'])).toBe(57.25);
  expect(firstParsedNumber(['سبعة وخمسين وثلث', '57 وثلث'])).toBeNull();
  expect(firstParsedNumber([])).toBeNull();
});
