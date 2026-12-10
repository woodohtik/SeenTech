import { describe, expect, test } from 'vitest';
import { duplicateShopIds, isTestShopCandidate } from './adminShopFlags';

// seen-superadmin-audit-2026-12-10-task.md, phase 2 items 3-4.

describe('isTestShopCandidate', () => {
  test('an email with a test tag', () => {
    for (const email of ['owner+test@x.com', 'a+qaverify1@x.com', 'b+5@x.com', 'c+saleem@x.com']) {
      expect(isTestShopCandidate({ ownerEmail: email, name: 'محل' })).toBe(true);
    }
  });
  test('a name with تست, اختبار or test', () => {
    expect(isTestShopCandidate({ ownerEmail: 'a@x.com', name: 'محل تست' })).toBe(true);
    expect(isTestShopCandidate({ ownerEmail: 'a@x.com', name: 'اختبار المبيعات' })).toBe(true);
    expect(isTestShopCandidate({ ownerEmail: 'a@x.com', name: 'My Test Shop' })).toBe(true);
  });
  test('a real shop is not', () => {
    expect(isTestShopCandidate({ ownerEmail: 'owner@gmail.com', name: 'خياط الأناقة' })).toBe(false);
    expect(isTestShopCandidate({ ownerEmail: 'owner+shop@gmail.com', name: 'Contest Tailors' })).toBe(false);
  });
});

describe('duplicateShopIds', () => {
  const shop = (id: string, name: string, ownerEmail: string, phone = '') => ({ id, name, ownerEmail, phone });

  test('the same name (spaces and case aside), the same email (its +tag aside), or the same phone', () => {
    const ids = duplicateShopIds([
      shop('1', 'خياط  الأناقة', 'a@x.com'),
      shop('2', 'خياط الأناقة', 'b@x.com'),
      shop('3', 'محل', 'Owner+test@x.com'),
      shop('4', 'محل آخر', 'owner@x.com'),
      shop('5', 'ثالث', 'c@x.com', '+966 50 123 4567'),
      shop('6', 'رابع', 'd@x.com', '0501234567'),
      shop('7', 'وحيد', 'e@x.com', '0559999999'),
    ]);
    expect([...ids].sort()).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  test('a missing phone or email matches nothing', () => {
    expect(duplicateShopIds([shop('1', 'أ', ''), shop('2', 'ب', '')]).size).toBe(0);
  });
});
