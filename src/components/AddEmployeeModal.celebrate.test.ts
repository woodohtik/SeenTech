import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// seen-first-time-celebrations-task.md, phase 2: «أضفت أول موظف» once the server made the employee, never
// after a refusal (the `!createRes.ok` branch returns before it).
describe('AddEmployeeModal: the first employee', () => {
  it('asked after the refusal branch, before the form is handed back', () => {
    const src = readFileSync('src/components/AddEmployeeModal.tsx', 'utf8');
    const refused = src.indexOf('if (!createRes.ok) {');
    const ask = src.indexOf("void celebrate('first_employee');");
    const done = src.indexOf('onSuccess();', refused);
    expect(refused).toBeGreaterThan(0);
    expect(ask).toBeGreaterThan(refused);
    expect(done).toBeGreaterThan(ask);
  });
});
