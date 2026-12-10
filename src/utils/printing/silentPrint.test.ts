// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// seen-split-large-files-task.md, wave D: the silent-print switch, its time
// limit and the circuit breaker, pinned before they move to
// utils/printing/silentPrint.ts. Imported through printManager.ts, which keeps
// exporting them after the move.

const send = vi.hoisted(() => vi.fn());
vi.mock('../printerDiscovery', () => ({
  canvasToEscPosRaster: () => new Uint8Array([1]),
  sendRawToPrinter: send,
  openCashDrawerCommand: () => new Uint8Array([27]),
}));
vi.mock('../printRelayClient', () => ({ isRelayPaired: () => false }));
vi.mock('html-to-image', () => ({ toCanvas: async () => ({ width: 576, height: 100 }) }));

import {
  SILENT_MAX_CONSECUTIVE_FAILURES, SILENT_TIMEOUT_MS, attemptSilentPrint, isSilentPrintCircuitOpen,
  isSilentPrintEnabled, resetSilentPrintCircuit, setSilentPrintEnabled, withTimeout,
} from '../printManager';

function linkUsb(size = '80mm') {
  localStorage.setItem('active_printer_id', 'p1');
  localStorage.setItem('active_printer_type', 'usb');
  localStorage.setItem('active_printer_size', size);
}
const scrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');

beforeEach(() => {
  localStorage.clear();
  resetSilentPrintCircuit();
  send.mockReset();
  send.mockResolvedValue(undefined);
  document.body.innerHTML = '<div id="receipt"><p>فاتورة</p></div>';
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 100 });
});
afterEach(() => {
  vi.useRealTimers();
  if (scrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', scrollHeight);
});

describe('the silent-print switch', () => {
  it('off with no printer, or with the system printer', () => {
    expect(isSilentPrintEnabled()).toBe(false);
    localStorage.setItem('active_printer_id', 'p1');
    localStorage.setItem('active_printer_type', 'system');
    expect(isSilentPrintEnabled()).toBe(false);
  });

  it('on by default with a linked printer; off once turned off; on again', () => {
    linkUsb();
    expect(isSilentPrintEnabled()).toBe(true);
    setSilentPrintEnabled(false);
    expect(localStorage.getItem('pos_silent_print')).toBe('false');
    expect(isSilentPrintEnabled()).toBe(false);
    setSilentPrintEnabled(true);
    expect(isSilentPrintEnabled()).toBe(true);
  });
});

describe('withTimeout', () => {
  it('the value when it comes in time', async () => {
    await expect(withTimeout(Promise.resolve(7), 50, 'x')).resolves.toBe(7);
  });

  it('a refusal past the limit', async () => {
    vi.useFakeTimers();
    const p = withTimeout(new Promise(() => {}), 1000, 'الطباعة');
    const caught = p.catch((e) => e);
    await vi.advanceTimersByTimeAsync(1001);
    expect(await caught).toBeInstanceOf(Error);
  });

  it('the limit is 14 seconds, and two failures open the breaker', () => {
    expect(SILENT_TIMEOUT_MS).toBe(14000);
    expect(SILENT_MAX_CONSECUTIVE_FAILURES).toBe(2);
  });
});

describe('attemptSilentPrint and the circuit breaker', () => {
  it('not tried: asked for the dialog, switched off, no printer, A4', async () => {
    linkUsb();
    expect(await attemptSilentPrint('receipt', { skipRawDevice: true })).toBeNull();
    expect(await attemptSilentPrint('receipt', { paperSize: 'A4' })).toBeNull();
    setSilentPrintEnabled(false);
    expect(await attemptSilentPrint('receipt', {})).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('a print that goes through comes back as is', async () => {
    linkUsb();
    const res = await attemptSilentPrint('receipt', {});
    expect(res).toMatchObject({ ok: true, method: 'raw-usb' });
  });

  it('two failures before anything is sent: null each time (the dialog opens), then the breaker stops trying', async () => {
    linkUsb();
    send.mockRejectedValue(new Error('USB غير موصول'));
    expect(await attemptSilentPrint('receipt', {})).toBeNull();
    expect(isSilentPrintCircuitOpen()).toBe(false);
    expect(await attemptSilentPrint('receipt', {})).toBeNull();
    expect(isSilentPrintCircuitOpen()).toBe(true);
    send.mockClear();
    expect(await attemptSilentPrint('receipt', {})).toBeNull();
    expect(send).not.toHaveBeenCalled();
    resetSilentPrintCircuit();
    expect(isSilentPrintCircuitOpen()).toBe(false);
  });

  it('a success resets the count', async () => {
    linkUsb();
    send.mockRejectedValueOnce(new Error('x'));
    await attemptSilentPrint('receipt', {});
    await attemptSilentPrint('receipt', {});
    send.mockRejectedValueOnce(new Error('x'));
    await attemptSilentPrint('receipt', {});
    expect(isSilentPrintCircuitOpen()).toBe(false);
  });

  it('a failure after the job was handed over: not ok, and no dialog (no second receipt)', async () => {
    linkUsb();
    send.mockRejectedValue(Object.assign(new Error('no confirmation'), { dispatched: true }));
    const res = await attemptSilentPrint('receipt', {});
    expect(res).toMatchObject({ ok: false, friendly: true });
  });

  it('turning the switch on again closes the breaker', async () => {
    linkUsb();
    send.mockRejectedValue(new Error('x'));
    await attemptSilentPrint('receipt', {});
    await attemptSilentPrint('receipt', {});
    expect(isSilentPrintCircuitOpen()).toBe(true);
    setSilentPrintEnabled(true);
    expect(isSilentPrintCircuitOpen()).toBe(false);
  });
});
