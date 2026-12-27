import { describe, expect, it } from 'vitest';
import ar from './locales/ar.json';
import en from './locales/en.json';
import ur from './locales/ur.json';
import { buildMomentContext } from '../server/assistantContext';
import { ASSISTANT_PERSONA_AND_KNOWLEDGE } from '../server/assistantReply';

/**
 * seen-customer-page-style-prefs-home-tab-task.md, phase 3: the shop's first
 * page is «الرئيسية» (Home / ہوم), not «لوحة التحكم» -- in the side menu, the
 * page's title, the tour, the permissions and the assistant. Its link stays
 * /dashboard and its permission dashboard.view.
 */
const get = (d: unknown, key: string): unknown => key.split('.').reduce<any>((x, p) => (x == null ? x : x[p]), d);

describe('«الرئيسية»', () => {
  it('the side menu and the page title, in the three languages', () => {
    for (const [d, name] of [[ar, 'الرئيسية'], [en, 'Home'], [ur, 'ہوم']] as const) {
      expect(get(d, 'common.dashboard')).toBe(name);
      expect(get(d, 'dashboard.title')).toBe(name);
      expect(get(d, 'tour.steps.dashboard.title')).toBe(name); // no emoji (seen-own-icons-task.md)
      expect(get(d, 'permissions.categories.dashboard')).toBe(name);
      expect(get(d, 'settings_page.staff.permissions.categories.dashboard')).toBe(name);
    }
  });

  it('the permissions name it too', () => {
    expect(get(ar, 'permissions.items.dashboard.dashboard_view.name')).toBe('عرض الرئيسية');
    expect(get(ar, 'settings_page.staff.permissions.items.dashboard.view.dashboard.name')).toBe('عرض الرئيسية');
    expect(get(ar, 'permissions.items.dashboard.dashboard_view.description')).toBe('السماح بالوصول للصفحة الرئيسية');
    expect(get(ar, 'permissions.items.tabs_screens.dashboard_view.description')).toBe('إظهار/إخفاء الصفحة الرئيسية في القائمة الجانبية');
    expect(get(ar, 'settings_page.staff.permissions.items.dashboard.view.tabs_screens.description')).toBe('إظهار/إخفاء الصفحة الرئيسية في القائمة الجانبية');
  });

  it('the assistant calls it «الرئيسية» (the link stays /dashboard)', () => {
    expect(buildMomentContext('home')).toContain('الرئيسية');
    expect(buildMomentContext('home')).not.toContain('لوحة التحكم');
    expect(ASSISTANT_PERSONA_AND_KNOWLEDGE).toContain('الرئيسية (/dashboard)');
    expect(ASSISTANT_PERSONA_AND_KNOWLEDGE).not.toContain('لوحة التحكم (/dashboard)');
  });
});
