/**
 * The words that save Salem's draft (seen-salem-employee-task.md, phase 3, item 2). After «أحفظه؟» the employee
 * says yes in a word: the whole message is the word, once the diacritics, the tatweel, the hamzas and a mark at
 * either end are gone. A fixed list -- anything else, «ايه بس غيّر السعر» included, goes to Salem as words.
 */
const ARABIC = ['ايه', 'ايوه', 'نعم', 'تمام', 'احفظ', 'احفظه', 'اوكي', 'طيب', 'توكل'];
const ENGLISH = ['yes', 'yeah', 'yep', 'ok', 'okay', 'sure', 'save', 'save it', 'go ahead'];
const URDU = ['ہاں', 'جی', 'جی ہاں', 'ٹھیک ہے', 'اوکے', 'محفوظ کریں', 'محفوظ کرو'];

/** Arabic letters the same however they were typed; English lower case. */
export function normalizeWord(text: string): string {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // diacritics, the dagger alif, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/^[\s.!?؟،,…]+|[\s.!?؟،,…]+$/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const WORDS = new Set([...ARABIC, ...ENGLISH, ...URDU].map(normalizeWord));

export function isApproval(text: string): boolean {
  const word = normalizeWord(text);
  return word.length > 0 && WORDS.has(word);
}
