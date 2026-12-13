// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { withFigures } from './Figures';

// seen-full-live-test-2026-12-13-task.md, ت5: «مقاس غير معتاد» read «(½ 23 إلى 69)» -- the fraction on the wrong side
// of its number. Each figure now sits in its own <bdi dir="ltr">, with the fraction right after the number: «23½».
afterEach(cleanup);

it('each figure in a guard message is its own left-to-right island, the fraction after the number', () => {
  const { container } = render(<p>{withFigures('أكبر من أي مقاس معتاد لـ«الطول» (⁦23 ½⁩ إلى ⁦69⁩).')}</p>);
  const figures = [...container.querySelectorAll('bdi')];
  expect(figures.map((b) => [b.getAttribute('dir'), b.textContent])).toEqual([['ltr', '23½'], ['ltr', '69']]);
  expect(container.textContent).toBe('أكبر من أي مقاس معتاد لـ«الطول» (23½ إلى 69).');
});

it('a message with no figures is left as it is', () => {
  const { container } = render(<p>{withFigures('القياس بالسنتيمتر؟')}</p>);
  expect(container.querySelector('bdi')).toBeNull();
  expect(container.textContent).toBe('القياس بالسنتيمتر؟');
});
