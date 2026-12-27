import { beforeAll, describe, expect, it } from 'vitest';
import i18n from 'i18next';
import en from '../../../i18n/locales/en.json';
import ar from '../../../i18n/locales/ar.json';
import { draftSections } from './draftText';
import { sectionsToPlainText } from '../chat/toolText';

// seen-salem-chat-buttons-task.md, phase 2: the draft's lines in the employee's language -- the comma too
// (the English preview showed «45، VAT included»).
const draft = { name: 'White Japanese', kind: 'fabric', unit: 'meter', pricePerUnit: 45, openingQuantity: 20, taxType: 'inclusive', minThreshold: 0 } as any;

beforeAll(async () => {
  await i18n.init({ lng: 'en', resources: { en: { translation: en }, ar: { translation: ar } }, interpolation: { escapeValue: false } });
});

describe('the draft as lines', () => {
  it('English: an English comma before the tax note', async () => {
    await i18n.changeLanguage('en');
    const text = sectionsToPlainText(draftSections(draft, i18n.t), i18n.t);
    expect(text).toContain(`, ${en.ai.inventory.tax_note_inclusive}`);
    expect(text).not.toContain('،');
  });

  it('Arabic: the Arabic comma', async () => {
    await i18n.changeLanguage('ar');
    const text = sectionsToPlainText(draftSections(draft, i18n.t), i18n.t);
    expect(text).toContain(`، ${ar.ai.inventory.tax_note_inclusive}`);
  });
});
