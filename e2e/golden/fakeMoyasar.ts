/**
 * A stand-in for Moyasar on this machine (seen-moyasar-payments-task.md, phase 8): the invoice endpoints the
 * server calls, and a payment page with two buttons. It answers in the shape of docs.moyasar.com. The server
 * uses it only with a test key and MOYASAR_API_URL on localhost (src/server/billing/config.ts).
 */
import http from 'node:http';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';

export type FakeInvoice = {
  id: string; status: string; amount: number; currency: string; description: string; url: string; expired_at: string;
  callback_url: string; success_url: string; back_url: string; metadata: Record<string, string>;
  payments: Array<{ id: string; status: string; amount: number; currency: string; refunded: number; source: { type: string; company: string } }>;
};

export async function startFakeMoyasar(secretKey: string, port = 0) {
  const invoices = new Map<string, FakeInvoice>();
  const state = { down: false, created: 0 };
  /** A webhook gets no events until its code comes back (docs.moyasar.com, Verify Webhook). */
  const hook = { id: 'c4bc247d-5288-4673-9b40-39c082ac7fbb', code: '482913', verified: false };
  let base = '';
  const attempt = (inv: FakeInvoice, status: 'paid' | 'failed') => {
    inv.payments.push({ id: crypto.randomUUID(), status, amount: inv.amount, currency: inv.currency, refunded: 0, source: { type: 'creditcard', company: 'mada' } });
    if (status === 'paid') inv.status = 'paid';
  };
  const server = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const url = new URL(req.url || '/', 'http://localhost');
    const json = (status: number, body: unknown) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    const page = /^\/pay\/([\w-]+)(?:\/(paid|failed))?$/.exec(url.pathname);
    if (page) {
      const inv = invoices.get(page[1]);
      if (!inv) return json(404, { type: 'invalid_request_error', message: 'not found', errors: null });
      if (page[2]) {
        attempt(inv, page[2] as 'paid' | 'failed');
        res.writeHead(302, { Location: page[2] === 'paid' ? `${inv.success_url}&id=${inv.id}&status=paid` : `/pay/${inv.id}` });
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!doctype html><html dir="rtl"><h1>${inv.amount / 100}</h1><a href="/pay/${inv.id}/paid">fake: pay</a> <a href="/pay/${inv.id}/failed">fake: decline</a> <a href="${inv.back_url}">fake: back</a></html>`);
    }
    if (state.down) return json(503, { type: 'api_error', message: 'down', errors: null });
    if (req.headers.authorization !== `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`) return json(401, { type: 'authentication_error', message: 'Invalid authorization credentials', errors: null });
    if (req.method === 'POST' && url.pathname === '/v1/invoices') {
      const body = JSON.parse(raw);
      const id = crypto.randomUUID();
      const inv: FakeInvoice = { ...body, id, status: 'initiated', url: `${base}/pay/${id}`, payments: [] };
      invoices.set(id, inv);
      state.created++;
      return json(201, inv);
    }
    const verify = /^\/v1\/webhooks\/([\w-]+)\/verify$/.exec(url.pathname);
    if (verify && req.method === 'POST') {
      if (verify[1] !== hook.id || JSON.parse(raw).code !== hook.code) return json(400, { type: 'webhook_verification_invalid', message: 'Verification code is incorrect', errors: null });
      hook.verified = true;
      return json(200, { id: hook.id, verified: true });
    }
    const one = /^\/v1\/invoices\/([\w-]+)(\/cancel)?$/.exec(url.pathname);
    const inv = one && invoices.get(one[1]);
    if (!inv) return json(404, { type: 'invalid_request_error', message: 'not found', errors: null });
    if (one![2] && req.method === 'PUT') inv.status = 'canceled';
    return json(200, inv);
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    base, invoices, state, hook, attempt,
    close: () => new Promise<void>((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
    /** The dashboard webhook, as Moyasar sends it. */
    event: (inv: FakeInvoice, type: string, secret: string, live = false) => {
      const p = inv.payments[inv.payments.length - 1];
      return { id: crypto.randomUUID(), type, created_at: new Date().toISOString(), secret_token: secret, account_name: null, live, data: { ...p, invoice_id: inv.id, metadata: inv.metadata } };
    },
  };
}
