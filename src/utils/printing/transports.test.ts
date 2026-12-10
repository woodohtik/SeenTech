// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// seen-split-large-files-task.md, wave D: the silent (ESC/POS) path -- which
// printer, in which order, how copies and failures go -- pinned before it
// moves to utils/printing/transports.ts. Imported through printManager.ts,
// which keeps exporting it after the move.

const send = vi.hoisted(() => vi.fn());
const paired = vi.hoisted(() => ({ value: false }));
vi.mock('../printerDiscovery', () => ({
  canvasToEscPosRaster: () => new Uint8Array([1, 2, 3]),
  sendRawToPrinter: send,
  openCashDrawerCommand: () => new Uint8Array([27, 112]),
}));
vi.mock('../printRelayClient', () => ({ isRelayPaired: () => paired.value }));
vi.mock('html-to-image', () => ({ toCanvas: async () => ({ width: 576, height: 100 }) }));

import {
  RAW_TRANSPORTS, buildTransportChain, getActivePrinterConfig, getRelayPrinterName,
  openCashDrawer, printElementViaRawDevice, type SilentPrintToken,
} from '../printManager';

function linkPrinter(p: Record<string, unknown>, size = '80mm') {
  localStorage.setItem('active_printer_id', String(p.id));
  localStorage.setItem('active_printer_type', String(p.type));
  localStorage.setItem('active_printer_size', size);
  localStorage.setItem('linked_printers', JSON.stringify([p]));
}
const scrollHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');

beforeEach(() => {
  localStorage.clear();
  send.mockReset();
  send.mockResolvedValue(undefined);
  paired.value = false;
  document.body.innerHTML = '<div id="receipt"><p>فاتورة</p></div>';
  Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 100 });
});
afterEach(() => {
  if (scrollHeight) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', scrollHeight);
});

describe('the active printer', () => {
  it('none linked: null', () => {
    expect(getActivePrinterConfig()).toBeNull();
  });

  it('read from storage, with its saved connection', () => {
    linkPrinter({ id: 'p1', type: 'network', ipAddress: '192.168.1.50', port: '9100', name: 'طابعة الكاشير' }, '58mm');
    expect(getActivePrinterConfig()).toEqual({
      id: 'p1', transport: 'network', size: '58mm', ipAddress: '192.168.1.50', port: '9100', baudRate: undefined, printerName: 'طابعة الكاشير',
    });
  });

  it('the transports that can take ESC/POS', () => {
    expect(RAW_TRANSPORTS).toEqual(['usb', 'serial', 'bluetooth', 'network', 'agent', 'relay']);
  });
});

describe('the order the silent paths are tried in', () => {
  it('the chosen one first, then the paired relay with a real printer name, then the network', async () => {
    paired.value = true;
    localStorage.setItem('linked_printers', JSON.stringify([{ id: 'r', type: 'relay', printerName: 'EPSON TM' }]));
    const res = await buildTransportChain({ id: 'p1', transport: 'usb', size: '80mm', ipAddress: '10.0.0.9' });
    expect(res).toEqual({ chain: ['usb', 'relay', 'network'], relayPrinterName: 'EPSON TM' });
  });

  it('no relay when it is not paired, and never the system printer', async () => {
    const res = await buildTransportChain({ id: 'p1', transport: 'system', size: '80mm' });
    expect(res.chain).toEqual([]);
  });

  it('a USB device name is never used as the relay printer name', () => {
    expect(getRelayPrinterName({ id: 'p1', transport: 'usb', size: '80mm', printerName: 'طابعة USB 0416:5011' })).toBeNull();
    expect(getRelayPrinterName({ id: 'p1', transport: 'relay', size: '80mm', printerName: 'EPSON TM' })).toBe('EPSON TM');
  });
});

describe('printElementViaRawDevice', () => {
  it('not for: no printer, the system printer, A4', async () => {
    expect(await printElementViaRawDevice('receipt')).toBeNull();
    linkPrinter({ id: 'p1', type: 'system' });
    expect(await printElementViaRawDevice('receipt')).toBeNull();
    linkPrinter({ id: 'p1', type: 'usb' }, 'A4');
    expect(await printElementViaRawDevice('receipt')).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('USB: one send per copy, the token marked dispatched', async () => {
    linkPrinter({ id: 'p1', type: 'usb' });
    const token: SilentPrintToken = { aborted: false, dispatched: false, inFlight: 0 };
    const res = await printElementViaRawDevice('receipt', { copies: 2, title: 'إيصال' }, token);
    expect(res).toMatchObject({ ok: true, method: 'raw-usb' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toBe('p1');
    expect(send.mock.calls[0][1]).toBe('usb');
    expect(send.mock.calls[0][3]).toMatchObject({ copies: 1, docName: 'إيصال' });
    expect(token).toEqual({ aborted: false, dispatched: true, inFlight: 0 });
  });

  it('the network takes the copies in one send', async () => {
    linkPrinter({ id: 'p1', type: 'network', ipAddress: '10.0.0.9', port: '9100' });
    await printElementViaRawDevice('receipt', { copies: 3 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][3]).toMatchObject({ copies: 3, ipAddress: '10.0.0.9', port: '9100', docName: 'SEEN POS Receipt' });
  });

  it('the chosen path fails: the next one prints', async () => {
    linkPrinter({ id: 'p1', type: 'usb', ipAddress: '10.0.0.9' });
    send.mockRejectedValueOnce(new Error('USB غير موصول'));
    const res = await printElementViaRawDevice('receipt');
    expect(res).toMatchObject({ ok: true, method: 'raw-network' });
    expect(send.mock.calls.map((c) => c[1])).toEqual(['usb', 'network']);
  });

  it('all fail: not ok, the chosen path\'s error first, nothing dispatched', async () => {
    linkPrinter({ id: 'p1', type: 'usb' });
    send.mockRejectedValue(new Error('USB غير موصول'));
    const token: SilentPrintToken = { aborted: false, dispatched: false, inFlight: 0 };
    const res = await printElementViaRawDevice('receipt', {}, token);
    expect(res).toMatchObject({ ok: false, friendly: true, userErrorKind: 'printer', method: 'raw-usb' });
    expect(res?.error).toContain('usb: USB غير موصول');
    expect(token.dispatched).toBe(false);
  });

  it('a send that failed after handing the job over counts as dispatched', async () => {
    linkPrinter({ id: 'p1', type: 'usb' });
    send.mockRejectedValue(Object.assign(new Error('no confirmation'), { dispatched: true }));
    const token: SilentPrintToken = { aborted: false, dispatched: false, inFlight: 0 };
    await printElementViaRawDevice('receipt', {}, token);
    expect(token.dispatched).toBe(true);
  });

  it('an aborted token starts nothing', async () => {
    linkPrinter({ id: 'p1', type: 'usb' });
    const res = await printElementViaRawDevice('receipt', {}, { aborted: true, dispatched: false, inFlight: 0 });
    expect(res).toMatchObject({ ok: false, method: 'none' });
    expect(send).not.toHaveBeenCalled();
  });

  it('the cash drawer after the print, when asked', async () => {
    linkPrinter({ id: 'p1', type: 'usb' });
    await printElementViaRawDevice('receipt', { openCashDrawer: true });
    expect(send).toHaveBeenCalledTimes(2);
    expect(Array.from(send.mock.calls[1][2] as Uint8Array)).toEqual([27, 112]);
  });
});

describe('openCashDrawer', () => {
  it('no direct printer: false', async () => {
    expect(await openCashDrawer()).toBe(false);
  });

  it('down the same chain until one opens it', async () => {
    linkPrinter({ id: 'p1', type: 'usb', ipAddress: '10.0.0.9' });
    send.mockRejectedValueOnce(new Error('x'));
    expect(await openCashDrawer()).toBe(true);
    expect(send.mock.calls.map((c) => c[1])).toEqual(['usb', 'network']);
    expect(send.mock.calls[1][3]).toMatchObject({ copies: 1, docName: 'SEEN POS Cash Drawer' });
  });
});
