// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import VisualMeasurements from './VisualMeasurements';
import { STYLE_GROUPS, STYLE_PARTS, type StyleOptionRow } from '../constants/styleOptions';
import { hasStyleDrawing } from './measurements/styleDrawings';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar', dir: () => 'rtl' } }),
}));

// seen-measurement-templates-task.md, phase 5: the options from data, each
// with its drawing; the shop's own with its picture; an old value by name.
afterEach(cleanup);

const row = (over: Partial<StyleOptionRow> & Pick<StyleOptionRow, 'group_key' | 'option_key' | 'kind'>): StyleOptionRow => ({
  label_ar: null, label_en: null, label_ur: null, image_url: null, sort: 0, hidden: false, ...over,
});

const group = (labelKey: string) => screen.getByRole('group', { name: labelKey });

describe('VisualMeasurements', () => {
  it('every built-in option has its drawing', () => {
    const missing = STYLE_GROUPS.flatMap((g) => g.options.filter((o) => !hasStyleDrawing(g.key, o.id)).map((o) => `${g.key}.${o.id}`));
    expect(missing).toEqual([]);
  });

  it('shows every group of the table, a choice calls onChange with its id', () => {
    const onChange = vi.fn();
    render(<VisualMeasurements values={{ collarType: 'classic' }} onChange={onChange} styleRows={[]} />);
    expect(screen.getAllByRole('group')).toHaveLength(STYLE_GROUPS.length);
    expect(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.closureType.snaps' }));
    expect(onChange).toHaveBeenCalledWith('closureType', 'snaps');
  });

  it('the shop\'s own option with its picture; a hidden one is not offered', () => {
    render(<VisualMeasurements values={{}} onChange={() => {}} styleRows={[
      row({ group_key: 'collarType', option_key: 'mandarin2', kind: 'builtin', hidden: true }),
      row({ group_key: 'collarType', option_key: 'c_ab12cd', kind: 'custom', label_ar: 'ياقة المحل', image_url: 'https://example.invalid/y.webp' }),
    ]} />);
    const collar = group('measurements.style_group.collarType');
    const mine = collar.querySelector('button[aria-label="ياقة المحل"]') ?? screen.getByRole('button', { name: 'ياقة المحل' });
    expect(mine.querySelector('img')?.getAttribute('src')).toBe('https://example.invalid/y.webp');
    expect(screen.queryByRole('button', { name: 'measurements.style.collarType.mandarin2' })).toBeNull();
  });

  it('a stored value no longer offered is still shown, chosen, by its name', () => {
    render(<VisualMeasurements values={{ cuffType: 'oldcut' }} onChange={() => {}} styleRows={[]} />);
    expect(screen.getByRole('button', { name: 'oldcut' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('read only: nothing can be chosen', () => {
    const onChange = vi.fn();
    render(<VisualMeasurements values={{}} onChange={onChange} readOnly styleRows={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

it('a shop option without a picture shows by its name only, no drawing', () => {
  render(<VisualMeasurements values={{}} onChange={() => {}} styleRows={[
    { group_key: 'collarType', option_key: 'c_ab12cd', kind: 'custom', label_ar: 'ياقة المحل', label_en: null, label_ur: null, image_url: null, sort: 0, hidden: false },
  ]} />);
  const button = screen.getByRole('button', { name: 'ياقة المحل' });
  expect(button.querySelector('svg, img')).toBeNull();
});

it('the old placeholder «plain» collar is not offered or pressed', () => {
  render(<VisualMeasurements values={{ collarType: 'plain', pocketType: 'single' }} onChange={() => {}} styleRows={[]} />);
  expect(screen.queryByRole('button', { name: 'plain' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'single' })).toBeNull();
});

// seen-splash-pickers-style-groups-google-signup-task.md, phase 4: a whole group hidden.
describe('VisualMeasurements, a group the shop hid', () => {
  const collarHidden = [{ group_key: 'collarType', hidden: true }];

  it('is not offered on a new order or customer -- not even with a default value pre-filled', () => {
    render(<VisualMeasurements values={{ collarType: 'classic' }} onChange={() => {}} styleRows={[]} styleGroups={collarHidden} />);
    expect(screen.getAllByRole('group')).toHaveLength(STYLE_GROUPS.length - 1);
    expect(screen.queryByRole('group', { name: 'measurements.style_group.collarType' })).toBeNull();
  });

  it('a stored value keeps it on the line or customer being edited, marked «مخفية»', () => {
    render(<VisualMeasurements values={{ collarType: 'classic' }} saved={{ collarType: 'classic' }} onChange={() => {}} styleRows={[]} styleGroups={collarHidden} />);
    expect(screen.getAllByRole('group')).toHaveLength(STYLE_GROUPS.length);
    expect(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('measurements.style_group_hidden')).toBeTruthy();
  });

  it('the old «not chosen» placeholder is not a stored value', () => {
    render(<VisualMeasurements values={{}} saved={{ collarType: 'plain' }} onChange={() => {}} styleRows={[]} styleGroups={collarHidden} />);
    expect(screen.getAllByRole('group')).toHaveLength(STYLE_GROUPS.length - 1);
  });

  it('every group hidden: nothing drawn, its heading neither', () => {
    const { container } = render(
      <VisualMeasurements values={{}} onChange={() => {}} styleRows={[]} heading={<h4>the heading</h4>}
        styleGroups={STYLE_GROUPS.map((g) => ({ group_key: g.key, hidden: true }))} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('a heading given is drawn above the groups', () => {
    render(<VisualMeasurements values={{}} onChange={() => {}} styleRows={[]} heading={<h4>the heading</h4>} />);
    expect(screen.getByRole('heading', { name: 'the heading' })).toBeTruthy();
  });
});

// seen-order-page-no-scroll-task.md, change 5: three groups to a row when the
// box itself is 992px or wider (a container query: the order page's box, not
// the screen). jsdom has no layout -- the threshold is checked here, the real
// widths in e2e/golden/zz-layout-guard.spec.ts.
describe('VisualMeasurements, groups to a row', () => {
  it('the box is the container; 3 groups from 62rem: a 1000px box has 3, a 900px box 2', () => {
    const { container } = render(<VisualMeasurements values={{}} onChange={() => {}} styleRows={[]} />);
    const grid = screen.getAllByRole('group')[0].parentElement!;
    expect(grid.parentElement!.classList.contains('@container')).toBe(true);
    const step = [...grid.classList].find((c) => /^@min-\[\d+rem\]:grid-cols-3$/.test(c));
    expect(step).toBeDefined();
    const px = Number(/\[(\d+)rem\]/.exec(step!)![1]) * 16;
    expect(px > 900 && px <= 1000).toBe(true);
    expect(grid.classList.contains('md:grid-cols-2')).toBe(true);
    expect(container.querySelectorAll('[class*="fixed"]')).toHaveLength(0); // nothing fixed inside a container
  });

  // seen-customer-page-style-prefs-home-tab-task.md, phase 2: the customer page's five parts.
  it('the five parts hold every group once', () => {
    const inParts = STYLE_PARTS.flatMap((p) => p.groups);
    expect([...inParts].sort()).toEqual(STYLE_GROUPS.map((g) => g.key).sort());
    expect(STYLE_PARTS.map((p) => p.key)).toEqual(['neck', 'chest', 'sleeve', 'closure', 'cutting']);
  });

  it('layout="parts": a heading per part, its groups under it; a part with nothing to offer is left out', () => {
    render(<VisualMeasurements layout="parts" values={{}} onChange={() => {}} styleRows={[]} styleGroups={[{ group_key: 'cuttingType', hidden: true }]} />);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(['measurements.style_part.neck', 'measurements.style_part.chest', 'measurements.style_part.sleeve', 'measurements.style_part.closure']);
    const neck = screen.getByRole('region', { name: 'measurements.style_part.neck' });
    expect(neck.querySelectorAll('[role="group"]')).toHaveLength(3);
  });

  it('the default look has no parts (the order page and the public link as they are)', () => {
    render(<VisualMeasurements values={{}} onChange={() => {}} styleRows={[]} />);
    expect(screen.queryAllByRole('heading', { level: 4 })).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'measurements.style_part.neck' })).toBeNull();
  });

  it('clearable: pressing the chosen option takes it back; otherwise it stays', () => {
    const onChange = vi.fn();
    const { unmount } = render(<VisualMeasurements clearable values={{ collarType: 'classic' }} onChange={onChange} styleRows={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    expect(onChange).toHaveBeenLastCalledWith('collarType', '');
    unmount();
    render(<VisualMeasurements values={{ collarType: 'classic' }} onChange={onChange} styleRows={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'measurements.style.collarType.classic' }));
    expect(onChange).toHaveBeenLastCalledWith('collarType', 'classic');
  });
});
