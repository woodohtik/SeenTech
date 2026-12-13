import { userErrorBody } from './userErrors';
import { captureServerException, logger } from "./logger.ts";

// =============================================================================
// ZATCA real onboarding (seen-zatca-real-onboarding-task.md), Phase ب step 6:
// called by POS.tsx right after create_pos_sale succeeds, for every sale.
// A complete no-op (the common case today -- no tenant has a production
// zatca_credentials row yet) until a tenant actually finishes real ZATCA
// onboarding; this endpoint is what activates per-tenant once that happens,
// with zero code changes needed elsewhere.
//
// The PIH chain (seen-readiness-fixes-task.md P2.2, ZATCA-07/08): the
// placeholder hash create_pos_sale writes is no longer what the chain hangs
// on. Each document is stamped at issue (ICV, UUID, lines), then signed by
// the server strictly in ICV order -- PIH = the previous document's real
// hash -- under one signing turn per shop (zatca_signing_begin/_store/_end,
// 20270103000001), and that signed XML is what is sent and resent.
// =============================================================================

// seen-readiness-fixes-task.md P2.4 -- the ZATCA send, shared by the routes and the queue.
type ZatcaSendResult = { status: number; body: any };
const reply = (status: number, body: any): ZatcaSendResult => ({ status, body });
function internalFailure(context: string, err: unknown): ZatcaSendResult {
  logger.error({ err }, context);
  captureServerException(err, { context });
  return { status: 500, body: userErrorBody(null, 'server') };
}
/** ZATCA turned the document down (a 4xx other than 429); anything else is worth retrying. */
function isZatcaRejection(err: any): boolean {
  const code = Number(err?.status ?? err?.statusCode);
  return err?.name === 'ZatcaApiError' && code >= 400 && code < 500 && code !== 429;
}
// seen-readiness-fixes-task.md P2.4: the send of an invoice or a credit note,
// called by the routes (the cashier's device asking for an immediate send)
// and by the ZATCA queue worker (/api/cron/zatca-queue).
async function zatcaSendDocument(kind: 'invoice' | 'credit_note', tenantId: string, refId: string): Promise<ZatcaSendResult> {
  const route = kind === 'invoice' ? '/api/zatca/submit-invoice' : '/api/zatca/submit-credit-note';
  const table = kind === 'invoice' ? 'tax_invoices' : 'sales_returns';
  const { supabaseAdmin } = await import("./supabase-admin.ts");

  const { data: prodCreds } = await supabaseAdmin
    .from('zatca_credentials')
    .select('certificate, private_key_encrypted, secret_encrypted, created_at')
    .eq('tenant_id', tenantId)
    .eq('csid_type', 'production')
    .maybeSingle();
  // No production certificate for this shop: nothing is sent.
  if (!prodCreds) return reply(200, { ok: true, status: 'not_applicable' });

  // seen-readiness-fixes-task.md P2.1/P2.2: what is sent is the document as
  // it was fixed at issue (ICV, UUID, date, lines) and signed in ICV order
  // (src/server/zatcaChain.ts) -- the same XML on every retry.
  const columns = 'id, tenant_id, icv, zatca_uuid, signed_xml, invoice_hash, zatca_status';
  const load = async () => {
    const q = supabaseAdmin.from(table).select(columns).eq('tenant_id', tenantId);
    const { data } = await (kind === 'invoice' ? q.eq('order_id', refId) : q.eq('id', refId)).maybeSingle();
    return data as any;
  };
  let doc = await load();
  if (!doc) return reply(404, { error: kind === 'invoice' ? 'Invoice not found for this order' : 'Credit note not found' });
  if (doc.zatca_status === 'cleared' || doc.zatca_status === 'reported') {
    return reply(200, { ok: true, status: doc.zatca_status, replayed: true });
  }
  // seen-simplified-invoice-no-trn-task.md, Q4: issued while the shop had no
  // VAT number -- outside the chain for good, nothing to send.
  if (doc.zatca_status === 'no_trn') {
    return reply(200, { ok: true, status: 'not_applicable', reason: 'no_trn' });
  }
  if (doc.icv === null || doc.icv === undefined) {
    return reply(409, { error: 'Issued before the ZATCA chain -- not sent' });
  }

  const { decryptZatcaSecret } = await import('./zatcaCrypto.ts');
  if (!doc.signed_xml) {
    const { data: tenant } = await supabaseAdmin
      .from('tenants')
      .select('name, vat_number, commercial_register, address, city, postal_code')
      .eq('id', tenantId)
      .maybeSingle();
    if (!tenant?.vat_number || !tenant?.name) {
      return reply(409, { error: 'Tenant tax settings incomplete; cannot submit to ZATCA' });
    }
    const { signPendingDocuments } = await import('./zatcaChain.ts');
    const seller = {
      legalName: tenant.name,
      vatNumber: tenant.vat_number,
      crn: tenant.commercial_register || undefined,
      street: tenant.address || undefined,
      city: tenant.city || undefined,
      postalCode: tenant.postal_code || undefined,
      countryCode: 'SA',
    };
    const key = {
      privateKeyPem: decryptZatcaSecret(prodCreds.private_key_encrypted),
      certificate: prodCreds.certificate,
      since: prodCreds.created_at,
    };
    // Every earlier document of the shop is signed first, in order.
    for (let round = 0; round < 10 && !doc.signed_xml; round++) {
      const r = await signPendingDocuments(supabaseAdmin, tenantId, seller, key);
      if (r.error) return internalFailure(`Error in ${route} (signing):`, new Error(r.error));
      if (r.busy) return reply(409, { error: 'ZATCA signing in progress for this shop' });
      doc = await load();
      if (r.signed === 0) break;
    }
    // Still unsigned with nothing left to sign: issued before the shop's
    // production certificate, so outside its chain.
    if (!doc?.signed_xml) return reply(200, { ok: true, status: 'not_applicable' });
  }

  const { clearInvoice, reportInvoice, ZatcaApiError } = await import('./zatcaApiClient.ts');
  const { qrFromDocument } = await import('./zatcaXades.ts');
  const isB2B = doc.signed_xml.includes('<cbc:InvoiceTypeCode name="0100000">');
  const auth = { binarySecurityToken: prodCreds.certificate, secret: decryptZatcaSecret(prodCreds.secret_encrypted) };
  const submission = {
    invoiceHash: doc.invoice_hash,
    uuid: doc.zatca_uuid,
    invoiceBase64: Buffer.from(doc.signed_xml, 'utf8').toString('base64'),
  };
  const now = new Date();

  try {
    // Atomic claim: only one request sends a given document at a time.
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from(table)
      .update({ zatca_status: 'pending' })
      .eq('id', doc.id)
      .not('zatca_status', 'in', '(cleared,reported,pending)')
      .select('id')
      .maybeSingle();
    if (claimError) return internalFailure(`Error in ${route} (claim):`, claimError);
    if (!claimed) {
      return reply(409, { error: `ZATCA submission already in progress or completed for this ${kind === 'invoice' ? 'invoice' : 'credit note'}` });
    }

    const result = isB2B
      ? await clearInvoice(submission, auth, 'production')
      : await reportInvoice(submission, auth, 'production');

    // ZATCA-09: a cleared (standard) document is printed with the QR ZATCA put in it.
    let clearedQr: string | null = null;
    if (isB2B) {
      let raw: any = result.raw;
      if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = null; } }
      if (typeof raw?.clearedInvoice === 'string') {
        clearedQr = qrFromDocument(Buffer.from(raw.clearedInvoice, 'base64').toString('utf8'));
      }
    }

    await supabaseAdmin
      .from(table)
      .update({
        zatca_status: isB2B ? 'cleared' : 'reported',
        zatca_response: result.raw,
        zatca_submitted_at: now.toISOString(),
        ...(clearedQr ? { zatca_qr: clearedQr } : {}),
      })
      .eq('id', doc.id);

    return reply(200, { ok: true, status: isB2B ? 'cleared' : 'reported' });
  } catch (err: any) {
    const isZatcaError = err instanceof ZatcaApiError;
    // ZATCA-17: ZATCA turning the document down (4xx) is a rejection; a
    // network failure, a timeout or ZATCA being down (5xx, 429) is retried.
    const failedStatus = isZatcaRejection(err) ? 'rejected' : 'retry';
    await supabaseAdmin
      .from(table)
      .update({
        zatca_status: failedStatus,
        zatca_response: isZatcaError ? err.body : { message: String(err?.message || err) },
        zatca_submitted_at: now.toISOString(),
      })
      .eq('id', doc.id);

    logger.error({ err }, `[zatca${route.slice('/api/zatca'.length)}]`);
    // B2B rejection must never look like success to the caller -- POS.tsx
    // surfaces this to the cashier instead of treating the sale as done.
    return reply(502, { error: `ZATCA rejected or failed to process this ${kind === 'invoice' ? 'invoice' : 'credit note'}`, status: failedStatus, isB2B });
  }
}
const zatcaSendInvoice = (tenantId: string, orderId: string) => zatcaSendDocument('invoice', tenantId, orderId);
const zatcaSendCreditNote = (tenantId: string, creditNoteId: string) => zatcaSendDocument('credit_note', tenantId, creditNoteId);

export type { ZatcaSendResult };
export { reply, internalFailure, isZatcaRejection, zatcaSendDocument, zatcaSendInvoice, zatcaSendCreditNote };
