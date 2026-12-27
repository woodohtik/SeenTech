// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { existsSync, statSync } from 'node:fs';
import { SalemAvatar, SALEM_FACE, SALEM_FACE_SMALL, salemFaceFor } from './SalemAvatar';

afterEach(cleanup);

describe('Salem\'s face (seen-salem-face-button-task.md)', () => {
  it('64px and under: the small file; larger: the big one', () => {
    expect(salemFaceFor(32)).toBe(SALEM_FACE_SMALL);
    expect(salemFaceFor(64)).toBe(SALEM_FACE_SMALL);
    expect(salemFaceFor(96)).toBe(SALEM_FACE);
    const { container } = render(<SalemAvatar size={120} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(SALEM_FACE);
  });

  it('both files are in public/, as they came (no larger than the task\'s)', () => {
    for (const file of [SALEM_FACE, SALEM_FACE_SMALL]) {
      const path = `public${file}`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(40_000);
    }
  });

  it('holds its size before it loads, and is hidden from a screen reader', () => {
    const { container } = render(<SalemAvatar size={64} />);
    const box = container.firstElementChild as HTMLElement;
    expect([box.style.width, box.style.height]).toEqual(['64px', '64px']);
    expect(box.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(box.textContent).toBe('');
  });

  it('a face that does not load: the old «س» in its place', () => {
    const { container } = render(<SalemAvatar size={38} />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.firstElementChild?.textContent).toBe('س');
  });
});
