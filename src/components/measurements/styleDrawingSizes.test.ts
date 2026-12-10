import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-style-drawings-redesign-task.md, phase 3 (founder questions 1, 2 and 5):
// the drawings showed at 28 px in a ~100 px card, grey until chosen. The new
// sizes, per screen, and the card that holds the 56 px drawing.
const src = (f: string) => readFileSync(f, 'utf8');

describe('the drawing sizes', () => {
  it('the choice screen: 56 px, cards at least 104 px high, dark before choosing', () => {
    const s = src('src/components/VisualMeasurements.tsx');
    expect(s).toContain('<StyleDrawing group={g.key} option={opt} size={56} />');
    expect(s).toMatch(/const OPTION_BASE = ".*min-h-\[104px\].*gap-1\.5|const OPTION_BASE = ".*gap-1\.5.*min-h-\[104px\]/);
    expect(s).toMatch(/const OPTION_OFF = "[^"]*\btext-content\b(?!-muted)/);
  });
  it('settings 48, the customer\'s cards 48 in a 64 (72 wide) box, the order chips 32, the print 40', () => {
    expect(src('src/components/settings/StyleOptionsSetting.tsx')).toContain('option={o} size={48}');
    const cards = src('src/components/customers/CustomerStyleCards.tsx');
    expect(cards).toContain('option={option} size={48}');
    expect(cards).toContain('w-16 h-16 main-640:w-[72px] main-640:h-[72px]');
    expect(src('src/components/measurements/StyleChoices.tsx')).toContain('option={e.option} size={32}');
    // The sheet's parts moved to measurementSheetParts.tsx; a blank sheet's options
    // at 40, a filled sheet's chosen cards at 56 (seen-order-sheet-untaxed-invoice-task.md, question 3).
    const sheet = src('src/components/printing/measurementSheetParts.tsx');
    expect(sheet).toContain('<OptionPicture group={group.key} option={o} size={40} />');
    expect(sheet).toContain('<OptionPicture group={group.key} option={o} size={56} />');
    expect(sheet).toContain("style={{ width: size, height: size, objectFit: 'cover' }}");
  });
});
