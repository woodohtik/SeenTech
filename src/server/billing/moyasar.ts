import type { MoyasarConfig } from './config.ts';

/** Moyasar's Invoices API (docs.moyasar.com): the hosted payment page. Amounts in halalas. */
export type MoyasarPayment = {
  id: string; status: string; amount: number; currency: string; refunded?: number;
  source?: { type?: string; company?: string } | null;
};
export type MoyasarInvoice = {
  id: string; status: string; amount: number; currency: string; url: string;
  metadata?: Record<string, string> | null; payments?: MoyasarPayment[] | null;
};
export type NewInvoice = {
  amount: number; currency: 'SAR'; description: string; callback_url: string; success_url: string; back_url: string;
  expired_at: string; metadata: Record<string, string>;
};
export interface MoyasarApi {
  createInvoice(input: NewInvoice): Promise<MoyasarInvoice>;
  fetchInvoice(id: string): Promise<MoyasarInvoice>;
  cancelInvoice(id: string): Promise<void>;
  /** A new webhook gets no events until its one-time code is sent back. */
  verifyWebhook(id: string, code: string): Promise<void>;
}

export class MoyasarError extends Error {
  constructor(readonly status: number, readonly type: string) {
    super(`moyasar answered ${status} (${type})`);
    this.name = 'MoyasarError';
  }
}

const TIMEOUT_MS = 10_000;

export function moyasarApi(config: Pick<MoyasarConfig, 'secretKey' | 'apiUrl'>, fetchImpl: typeof fetch = fetch): MoyasarApi {
  // Basic: the secret key as the user name, no password.
  const auth = `Basic ${Buffer.from(`${config.secretKey}:`).toString('base64')}`;
  const call = async (method: string, path: string, body?: unknown): Promise<any> => {
    const res = await fetchImpl(`${config.apiUrl}/v1${path}`, {
      method,
      headers: { Authorization: auth, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await res.json().catch(() => null) as any;
    if (!res.ok) throw new MoyasarError(res.status, typeof data?.type === 'string' ? data.type : 'unknown');
    return data;
  };
  const invoice = (data: any): MoyasarInvoice => {
    if (!data || typeof data.id !== 'string' || typeof data.status !== 'string') throw new MoyasarError(200, 'unexpected_answer');
    return data as MoyasarInvoice;
  };
  return {
    createInvoice: async (input) => {
      const made = invoice(await call('POST', '/invoices', input));
      if (!/^https:\/\//.test(made.url || '') && !(config.apiUrl.startsWith('http://') && made.url?.startsWith(config.apiUrl))) throw new MoyasarError(200, 'unexpected_url');
      return made;
    },
    fetchInvoice: async (id) => invoice(await call('GET', `/invoices/${encodeURIComponent(id)}`)),
    cancelInvoice: async (id) => { await call('PUT', `/invoices/${encodeURIComponent(id)}/cancel`); },
    verifyWebhook: async (id, code) => { await call('POST', `/webhooks/${encodeURIComponent(id)}/verify`, { code }); },
  };
}
