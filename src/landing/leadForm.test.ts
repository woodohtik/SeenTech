// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// seen-seo-home-landing-pages-task.md phase 4 / seen-trust-compliance-task.md
// phase 5: public/assets/lead-form.js sends the form to POST /api/leads and
// shows its success only after the server says ok.
const script = readFileSync('public/assets/lead-form.js', 'utf8');

function mount() {
  document.body.innerHTML = `
    <form data-lead-kind="waitlist_womens" novalidate>
      <div data-lead-fields>
        <div class="field"><input name="name"></div>
        <div class="field"><input name="phone"></div>
        <div class="field"><input name="city"></div>
        <div class="field"><select name="interest"><option value="">—</option><option value="abayas">عبايات</option></select></div>
        <input name="website" value="">
        <p data-lead-error hidden></p>
        <button type="submit"><span data-lead-label>سجل اهتمامك</span><span data-lead-busy hidden>جارٍ الإرسال</span></button>
      </div>
      <div class="success" data-lead-success></div>
    </form>`;
  new Function(script)();
  const form = document.querySelector('form')!;
  const set = (n: string, v: string) => { (form.elements.namedItem(n) as HTMLInputElement).value = v; };
  return { form, set, submit: () => form.dispatchEvent(new Event('submit', { cancelable: true })) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('lead-form.js', () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it('a wrong field is marked and nothing is sent', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { form, set, submit } = mount();
    set('name', 'مشغل ريم'); set('phone', '0112345678'); set('city', 'جدة'); set('interest', 'abayas');
    submit(); await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(form.querySelector('[name=phone]')!.closest('.field')!.classList.contains('invalid')).toBe(true);
  });

  it('sends the fields, and shows success only after the server says ok', async () => {
    let answer!: (r: unknown) => void;
    const fetchMock = vi.fn(() => new Promise((r) => { answer = r; }));
    vi.stubGlobal('fetch', fetchMock);
    const { form, set, submit } = mount();
    set('name', 'مشغل ريم'); set('phone', '055 123 4567'); set('city', 'جدة'); set('interest', 'abayas');
    submit(); await flush();
    expect(fetchMock).toHaveBeenCalledWith('/api/leads', expect.objectContaining({ method: 'POST' }));
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(body).toEqual({ kind: 'waitlist_womens', name: 'مشغل ريم', phone: '0551234567', city: 'جدة', interest: 'abayas', website: '' });
    const button = form.querySelector('button')!;
    expect(button.disabled).toBe(true);
    expect((form.querySelector('[data-lead-busy]') as HTMLElement).hidden).toBe(false);
    expect(form.querySelector('[data-lead-success]')!.classList.contains('show')).toBe(false);
    answer({ ok: true, json: async () => ({ ok: true }) }); await flush(); await flush();
    expect(form.querySelector('[data-lead-success]')!.classList.contains('show')).toBe(true);
    expect((form.querySelector('[data-lead-fields]') as HTMLElement).style.display).toBe('none');
  });

  it('on a failure: a clear message, the fields kept, the button back', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429, json: async () => ({ error: 'too_many' }) })));
    const { form, set, submit } = mount();
    set('name', 'مشغل ريم'); set('phone', '0551234567'); set('city', 'جدة'); set('interest', 'abayas');
    submit(); await flush(); await flush();
    expect((form.querySelector('[data-lead-error]') as HTMLElement).hidden).toBe(false);
    expect((form.querySelector('[name=name]') as HTMLInputElement).value).toBe('مشغل ريم');
    expect(form.querySelector('button')!.disabled).toBe(false);
    expect(form.querySelector('[data-lead-success]')!.classList.contains('show')).toBe(false);
  });
});
