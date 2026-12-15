import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';

// seen-order-speed-number-fields-task.md, phase 3 (the end): every number field is a NumberField now. A new
// `type="number"` input fails ESLint (an error; it was a warning until none was left): the browser's number field drops Arabic digits, changes with
// the mouse wheel and keeps a 0 to delete. A chart's number axis (recharts) is not a field.
describe('the lint rule: no type="number" input', () => {
  const lint = async (code: string) => {
    const eslint = new ESLint();
    const [result] = await eslint.lintText(code, { filePath: 'src/components/__lint_probe__.tsx' });
    return result.messages.filter((m) => m.ruleId === 'seen/no-number-input').map((m) => m.severity);
  };

  // A warning first, then an error once none is left (the task's rule): none is left, so it is an error (2).
  it('fails on an input, an Input or an IconInput of type number', async () => {
    expect(await lint('export const A = () => <input type="number" />;\n')).toEqual([2]);
    expect(await lint("declare const IconInput: any; export const B = () => <IconInput type='number' />;\n")).toEqual([2]);
    expect(await lint('declare const Input: any; export const C = () => <Input type={"number"} />;\n')).toEqual([2]);
  }, 60_000);

  it('is quiet on a NumberField, a text input, and a chart axis', async () => {
    expect(await lint('declare const NumberField: any; export const D = () => <NumberField kind="money" value={1} onValueChange={() => {}} />;\n')).toEqual([]);
    expect(await lint('export const E = () => <input type="text" inputMode="numeric" />;\n')).toEqual([]);
    expect(await lint('declare const XAxis: any; export const F = () => <XAxis type="number" />;\n')).toEqual([]);
  }, 60_000);
});
