// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { isTourRunning } from './tourEvents';

describe('isTourRunning', () => {
  afterEach(() => { document.body.className = ''; document.body.removeAttribute('data-guide-running'); });

  it('the old tour (driver.js marks the page)', () => {
    expect(isTourRunning()).toBe(false);
    document.body.classList.add('driver-active');
    expect(isTourRunning()).toBe(true);
  });

  it('«دليل أول طلب» too: help clips stay away from it (seen-first-order-guide-task.md)', () => {
    document.body.setAttribute('data-guide-running', '');
    expect(isTourRunning()).toBe(true);
  });
});
