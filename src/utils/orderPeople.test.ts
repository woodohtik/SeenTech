import { describe, expect, it } from 'vitest';
import { PEOPLE_TEMPLATE_HEADER, parsePeopleRows, peopleSizeCheck } from './orderPeople';

// seen-open-verticals-task.md, wave 3 (item 4): an order's people from Excel.
describe('parsePeopleRows', () => {
  it('the template: name, size, embroidered name, department', () => {
    expect(PEOPLE_TEMPLATE_HEADER).toEqual(['الاسم', 'المقاس', 'الاسم المطرّز', 'القسم']);
  });
  it('reads the rows under the header, trimmed; blank rows skipped', () => {
    const raw = [['الاسم', 'المقاس', 'الاسم المطرّز', 'القسم'], [' د. سارة ', 'm', 'Dr. Sara', 'الطوارئ'], ['', '', '', ''], ['أ. خالد', 'L', '', '']];
    expect(parsePeopleRows(raw)).toEqual([
      { name: 'د. سارة', size: 'M', embroidered_name: 'Dr. Sara', department: 'الطوارئ' },
      { name: 'أ. خالد', size: 'L', embroidered_name: null, department: null },
    ]);
  });
  it('a sheet with no header row is read from its first row', () => {
    expect(parsePeopleRows([['سارة', 'S']])).toEqual([{ name: 'سارة', size: 'S', embroidered_name: null, department: null }]);
  });
  it('2000 people at most', () => expect(parsePeopleRows(Array.from({ length: 2500 }, (_, i) => [`p${i}`])).length).toBe(2000));
});

describe('peopleSizeCheck', () => {
  it("each size's people against the order's sizes; a gap is shown", () => {
    const people = [{ size: 'M' }, { size: 'M' }, { size: 'L' }];
    const matrix = [{ size: 'M', qty: 2, meters: 0 }, { size: 'L', qty: 3, meters: 0 }];
    expect(peopleSizeCheck(people, matrix)).toEqual([{ size: 'L', people: 1, ordered: 3 }]);
  });
});
