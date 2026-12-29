import { describe, expect, it } from 'vitest';
import { verticalIcon } from './verticalIcons';

describe('verticalIcon (seen-own-icons-task.md)', () => {
  it("a men's tailor: the thobe for «مبروك», the bisht for «الأفضل»", () => {
    expect(verticalIcon('celebrate', 'mens_tailoring')).toBe('seen-thobe');
    expect(verticalIcon('best', 'mens_tailoring')).toBe('seen-bisht');
  });

  it("a women's shop never gets a thobe or a bisht", () => {
    for (const v of ['womens_tailoring', 'specialty_clothing']) {
      for (const k of ['celebrate', 'best'] as const) expect(['seen-thobe', 'seen-bisht']).not.toContain(verticalIcon(k, v));
    }
    expect(verticalIcon('celebrate', 'womens_tailoring')).toBe('seen-dress');
    expect(verticalIcon('best', 'womens_tailoring')).toBe('seen-abaya');
  });

  it('a fabric store, a ready-made shop and a furniture workshop: their own', () => {
    expect(verticalIcon('best', 'fabric_store')).toBe('seen-fabric-bolt');
    expect(verticalIcon('celebrate', 'ready_made')).toBe('hanger');
    expect(verticalIcon('best', 'furniture')).toBe('seen-sofa');
  });

  it("an unknown or missing activity: the men's", () => {
    expect(verticalIcon('celebrate', undefined)).toBe('seen-thobe');
    expect(verticalIcon('best', 'nope')).toBe('seen-bisht');
  });
});
