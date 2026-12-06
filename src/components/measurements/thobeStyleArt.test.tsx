import React from 'react';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ThobeFigureArt from './ThobeFigureArt';
import { DRAWN_OPTIONS, drawnStyle, type DrawnGroup } from './thobeStyleArt';

// seen-thobe-tap-style-prefs-task.md, phase 2 and phase 6 item 3.
const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8').trimEnd();
const draw = (styleValues?: object, dimmed = false) => renderToStaticMarkup(<ThobeFigureArt styleValues={styleValues} dimmed={dimmed} />);

describe('the thobe without a choice', () => {
  it('is the drawing of before, to the character', () => {
    expect(draw()).toBe(fixture('thobe-art-today.svg'));
    expect(draw(undefined, true)).toBe(fixture('thobe-art-today-dimmed.svg'));
  });
  it('the same with empty values, the groups it does not draw, a shop\'s own option or an old value', () => {
    for (const v of [{}, { collarType: '' }, { collarPadding: 'hard', cuttingType: 'saudi' }, { collarType: 'c_wide1' }, { cuffType: 'plain', pocketType: 'single' }]) {
      expect(draw(v)).toBe(fixture('thobe-art-today.svg'));
    }
  });
});

describe('each drawn option', () => {
  for (const [group, ids] of Object.entries(DRAWN_OPTIONS) as [DrawnGroup, readonly string[]][]) {
    it(`${group}: every option draws differently`, () => {
      const out = ids.map((id) => draw({ [group]: id }));
      expect(new Set(out).size).toBe(ids.length);
    });
  }
  it('drawnStyle keeps only the built-in options of the 11 groups', () => {
    expect(drawnStyle({ collarType: 'classic', collarPadding: 'hard', pocketShape: 'c_abc12', cuffStyle: 'cufflink' })).toEqual({ collarType: 'classic', cuffStyle: 'cufflink' });
  });
  it('choosing then taking the choice back returns the part to its usual shape', () => {
    expect(draw({ collarType: 'classic' })).not.toBe(draw({}));
    expect(draw({ collarType: '' })).toBe(draw({}));
  });
});

describe('options that cancel others', () => {
  it('«بدون جيب» draws no pocket, whatever its shape', () => {
    const html = draw({ pocketType: 'none', pocketShape: 'flap' });
    expect(html).not.toContain('data-style-part="pocket"');
    expect(html).not.toContain('M500,208');
  });
  it('«سادة» draws no cuff, so no cuff shape', () => {
    expect(draw({ cuffStyle: 'plain', cuffType: 'round' })).toBe(draw({ cuffStyle: 'plain', cuffType: 'angled' }));
    expect(draw({ cuffStyle: 'plain' })).not.toContain('M90,436 L151,476');
  });
  it('a hidden closing draws no buttons, zip or snaps', () => {
    const plain = draw({ closureVisibility: 'hidden' });
    expect(draw({ closureVisibility: 'hidden', closureType: 'zipper' })).toBe(plain);
    expect(draw({ closureVisibility: 'hidden', closureType: 'snaps' })).toBe(plain);
    expect(plain).not.toContain('cy="232"');
  });
});
