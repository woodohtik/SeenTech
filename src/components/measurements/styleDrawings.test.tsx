// @vitest-environment jsdom
/**
 * seen-style-drawings-redesign-task.md, phase 4: the 39 tailoring option
 * drawings on a 64x64 canvas, in the current colour only (they follow the
 * selected button's white, the print's black and the theme), and a shop's own
 * option shows its picture, or nothing without one.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { STYLE_GROUPS } from '../../constants/styleOptions';
import { StyleDrawing } from './styleDrawings';

afterEach(cleanup);

const every = (STYLE_GROUPS as unknown as { key: string; options: { id: string }[] }[])
  .flatMap((g) => g.options.map((o) => [g.key, o.id] as const));

describe('the tailoring option drawings', () => {
  it('there are 39, each on a 64x64 canvas', () => {
    expect(every).toHaveLength(39);
    for (const [group, id] of every) {
      const svg = render(<StyleDrawing group={group} option={{ id, imageUrl: null }} />).container.querySelector('svg');
      expect(svg, `${group}.${id}`).not.toBeNull();
      expect(svg!.getAttribute('viewBox'), `${group}.${id}`).toBe('0 0 64 64');
      cleanup();
    }
  });

  it('no drawing has a fixed colour: every fill and stroke is the current colour or none', () => {
    for (const [group, id] of every) {
      const { container } = render(<StyleDrawing group={group} option={{ id, imageUrl: null }} />);
      for (const el of Array.from(container.querySelectorAll('svg, svg *'))) {
        for (const attr of ['fill', 'stroke']) {
          const v = el.getAttribute(attr);
          if (v !== null) expect(['currentColor', 'none'], `${group}.${id} <${el.tagName}> ${attr}=${v}`).toContain(v);
        }
      }
      cleanup();
    }
  });

  it('a shop option with a picture shows it; without one, nothing', () => {
    const img = render(<StyleDrawing group="collarType" option={{ id: 'c_shop1', imageUrl: 'https://example.invalid/a.png' }} size={56} />).container.querySelector('img');
    expect(img?.getAttribute('width')).toBe('56');
    cleanup();
    expect(render(<StyleDrawing group="collarType" option={{ id: 'c_shop1', imageUrl: null }} />).container.innerHTML).toBe('');
  });
});
