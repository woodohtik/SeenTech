import type express from 'express';
import crypto from "crypto";
import { authenticate } from "../middleware/authMiddleware.ts";
import { requirePermission } from '../middleware/requirePermission.ts';
import { logger } from "../logger.ts";
import { asyncHandler, internalError } from '../http';
import { zatcaSendInvoice, zatcaSendCreditNote } from '../zatcaSend';

// =============================================================================
// ZATCA merchant onboarding wizard (seen-zatca-service-process.md) -- the
// sequence a tenant runs ONCE to actually connect to ZATCA (CSR -> OTP ->
// Compliance CSID -> compliance tests -> Production CSID). Everything above
// this point (submit-invoice) only starts working for a tenant once this
// sequence has completed and a 'production' zatca_credentials row exists.
// Owner/admin only -- same gate as /api/tenant/settings, since this writes
// tenant-identifying certificates, not day-to-day sale data.
//
// seen-launch-readiness-report.md blocker #1: requestComplianceCsid/
// submitComplianceInvoice/requestProductionCsid were ALL hardcoded to
// 'sandbox' -- including Production CSID, which ZATCA's own process issues
// from the real production gateway (.../core), never the developer-portal
// sandbox. A CSID minted that way would fail on the very first real sale.
// zatcaTestEnvironment() below controls only the TEST phase (Compliance
// CSID + compliance test invoices); Production CSID issuance is hardcoded
// to 'production' just below, deliberately not tied to this variable.
// =============================================================================

function zatcaTestEnvironment(): 'sandbox' | 'simulation' {
  const raw = (process.env.ZATCA_TEST_ENVIRONMENT || 'sandbox').trim().toLowerCase();
  return raw === 'simulation' ? 'simulation' : 'sandbox';
}

export function registerZatcaRoutes(app: express.Express) {
  app.post("/api/zatca/submit-invoice", authenticate, asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    const { orderId } = req.body || {};
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });
    if (typeof orderId !== 'string' || !orderId) return res.status(400).json({ error: 'orderId is required' });
    const r = await zatcaSendInvoice(tenantId, orderId);
    return res.status(r.status).json(r.body);
  }));
  // =============================================================================
  // seen-ai-assistant-zatca-cr-task.md, ZATCA #1: submits a credit note
  // (sales_returns row, created today via CreditNotes.tsx) to ZATCA as type
  // code 381, referencing the original invoice via cac:BillingReference.
  // Mirrors /api/zatca/submit-invoice's shape closely on purpose (two-pass
  // build -> hash -> sign -> rebuild, atomic claim, chain-tip swap) --
  // deliberately NOT a shared helper with submit-invoice: the two pull from
  // different source tables (sales_returns vs tax_invoices/orders) with just
  // enough different field shapes that forcing one shared function would
  // trade a little duplication for a worse, harder-to-follow abstraction.
  //
  // Debit notes (383) are NOT wired here -- there is no existing data model or
  // UI anywhere in this project for "debit note" the way CreditNotes.tsx/
  // sales_returns already exist for credit notes (a debit note is a merchant
  // invoicing a customer for MORE after the fact, not a return -- a different
  // business flow with no current anchor point). buildCreditNoteXml in
  // zatcaInvoiceXml.ts already supports either via its invoiceTypeCode
  // parameter, so adding a debit-note route later is mechanical once that
  // workflow actually exists; inventing one now with no real entry point
  // would just be dead, never-wired code.
  // =============================================================================
  app.post("/api/zatca/submit-credit-note", authenticate, asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    const { creditNoteId } = req.body || {};
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });
    if (typeof creditNoteId !== 'string' || !creditNoteId) return res.status(400).json({ error: 'creditNoteId is required' });
    const r = await zatcaSendCreditNote(tenantId, creditNoteId);
    return res.status(r.status).json(r.body);
  }));
  app.get("/api/zatca/onboarding-status", authenticate, requirePermission('settings.tax'), asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const [{ data: pending }, { data: creds }] = await Promise.all([
      supabaseAdmin.from('zatca_pending_csr').select('created_at').eq('tenant_id', tenantId).maybeSingle(),
      supabaseAdmin.from('zatca_credentials').select('csid_type').eq('tenant_id', tenantId),
    ]);

    res.json({
      hasPendingCsr: !!pending,
      hasComplianceCsid: (creds || []).some((c: any) => c.csid_type === 'compliance'),
      hasProductionCsid: (creds || []).some((c: any) => c.csid_type === 'production'),
    });
  }));
  app.post("/api/zatca/generate-csr", authenticate, requirePermission('settings.tax'), asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { data: tenant } = await supabaseAdmin
      .from('tenants')
      .select('name, vat_number, commercial_register, address, city')
      .eq('id', tenantId)
      .maybeSingle();

    // Mirrors the submit-invoice route's own guard: never build a CSR under
    // an incomplete/fabricated identity. The wizard's own "confirm data" step
    // (أ) is what should normally catch this before the user even reaches the
    // "generate CSR" button.
    if (!tenant?.name || !tenant?.vat_number || !tenant?.commercial_register || !tenant?.address || !tenant?.city) {
      return res.status(409).json({ error: 'بيانات المنشأة ناقصة (الاسم، الرقم الضريبي، السجل التجاري، العنوان، المدينة) -- أكمِلها من تبويب الملف الشخصي أولاً' });
    }

    const { generateTestKeyPair: generateEcKeyPair } = await import('../zatcaSigning.ts');
    const { generateZatcaCsr } = await import('../zatcaCsr.ts');
    const { encryptZatcaSecret } = await import('../zatcaCrypto.ts');

    const egsSerialNumber = `seen-${String(tenantId).slice(0, 8)}-${Date.now()}`;
    const { privateKeyPem, publicKeyPem } = generateEcKeyPair();
    // Phase 4 decision (seen-zatca-service-process.md): one CSID per TENANT,
    // not per branch -- zatca_credentials has no branch_id, UNIQUE(tenant_id,
    // csid_type) only. organizationUnitName is set to the tenant's own legal
    // name rather than a specific branch identifier on purpose; revisit only
    // if a real tenant explicitly needs per-branch invoice units.
    // P6 (ZATCA-05): the organisation is the taxpayer's name (it was the VAT
    // number), the EGS string "1-..|2-..|3-.." is the SAN serial number (it
    // was the common name), the template name follows the environment the
    // compliance request goes to, and ZATCA is sent the base64 of the PEM.
    const { csrForZatca } = generateZatcaCsr(
      {
        countryCode: 'SA',
        organizationUnitName: tenant.name,
        organizationName: tenant.name,
        commonName: `Seen-${egsSerialNumber}`,
        vatNumber: tenant.vat_number,
        egsSerialNumber: `1-Seen|2-SeenPOS|3-${egsSerialNumber}`,
        environment: zatcaTestEnvironment(),
        location: tenant.city,
        businessCategory: 'Tailoring and Garment Services',
      },
      privateKeyPem,
      publicKeyPem
    );
    const csrBase64 = csrForZatca;

    const { error } = await supabaseAdmin.from('zatca_pending_csr').upsert({
      tenant_id: tenantId,
      private_key_encrypted: encryptZatcaSecret(privateKeyPem),
      csr_base64: csrBase64,
      egs_serial_number: egsSerialNumber,
      created_at: new Date().toISOString(),
    });
    if (error) return internalError(res, "Error in POST /api/zatca/generate-csr:", error);

    res.json({ csrBase64 });
  }));
  app.post("/api/zatca/request-compliance-csid", authenticate, requirePermission('settings.tax'), asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });
    if (!otp) return res.status(400).json({ error: 'رمز OTP مطلوب' });

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { data: pending } = await supabaseAdmin
      .from('zatca_pending_csr')
      .select('csr_base64, private_key_encrypted')
      .eq('tenant_id', tenantId)
      .maybeSingle();
    if (!pending) return res.status(409).json({ error: 'لا يوجد CSR معلَّق -- ولِّد واحداً أولاً (الخطوة ب)' });
    // P6 (ZATCA-05): a CSR made before the template fix is the raw DER, with
    // no certificate template name -- ZATCA refuses it. Ask for a new one.
    if (!Buffer.from(String(pending.csr_base64 || ''), 'base64').toString('utf8').startsWith('-----BEGIN CERTIFICATE REQUEST-----')) {
      return res.status(409).json({ error: 'طلب الشهادة المحفوظ بصيغة قديمة -- أعد توليده (الخطوة ب) ثم أدخل رمز OTP جديداً', code: 'csr_outdated' });
    }

    const { requestComplianceCsid, ZatcaApiError } = await import('../zatcaApiClient.ts');
    const { encryptZatcaSecret, extractCertificateExpiry } = await import('../zatcaCrypto.ts');

    try {
      const result = await requestComplianceCsid(pending.csr_base64, otp, zatcaTestEnvironment());
      const { error } = await supabaseAdmin.from('zatca_credentials').upsert(
        {
          tenant_id: tenantId,
          csid_type: 'compliance',
          certificate: result.binarySecurityToken,
          private_key_encrypted: pending.private_key_encrypted, // already encrypted -- same key pair the CSR was built with
          secret_encrypted: encryptZatcaSecret(result.secret),
          request_id: result.requestId,
          expires_at: extractCertificateExpiry(result.binarySecurityToken)?.toISOString() ?? null,
          expiry_alert_sent_at: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tenant_id,csid_type' }
      );
      if (error) return internalError(res, "Error in POST /api/zatca/request-compliance-csid:", error);

      res.json({ ok: true });
    } catch (err: any) {
      if (err instanceof ZatcaApiError) {
        logger.error({ err }, '[zatca/request-compliance-csid]');
        return res.status(502).json({ error: 'رفضت زاتكا طلب Compliance CSID -- تحقَّق من صحة رمز OTP', details: err.body });
      }
      internalError(res, "Error in POST /api/zatca/request-compliance-csid:", err);
    }
  }));
  app.post("/api/zatca/run-compliance-tests", authenticate, requirePermission('settings.tax'), asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const [{ data: creds }, { data: tenant }] = await Promise.all([
      supabaseAdmin.from('zatca_credentials').select('certificate, private_key_encrypted, secret_encrypted').eq('tenant_id', tenantId).eq('csid_type', 'compliance').maybeSingle(),
      supabaseAdmin.from('tenants').select('name, vat_number, commercial_register, address, city').eq('id', tenantId).maybeSingle(),
    ]);
    if (!creds) return res.status(409).json({ error: 'لا توجد شهادة Compliance CSID بعد -- أكمِل خطوة OTP أولاً' });

    const { decryptZatcaSecret } = await import('../zatcaCrypto.ts');
    const { signZatcaDocument } = await import('../zatcaInvoiceXml.ts');
    const { ZATCA_FIRST_PIH, readZatcaCertificate } = await import('../zatcaXades.ts');
    const { riyadhDateTime } = await import('../zatcaChain.ts');
    const { submitComplianceInvoice, ZatcaApiError } = await import('../zatcaApiClient.ts');

    const privateKeyPem = decryptZatcaSecret(creds.private_key_encrypted);
    const auth = { binarySecurityToken: creds.certificate, secret: decryptZatcaSecret(creds.secret_encrypted) };
    const certificate = readZatcaCertificate(creds.certificate);
    const at = riyadhDateTime(new Date());
    const seller = {
      legalName: tenant?.name || 'Seen Test Merchant',
      vatNumber: tenant?.vat_number || '399999999900003',
      crn: tenant?.commercial_register || undefined,
      street: tenant?.address || undefined,
      city: tenant?.city || undefined,
      countryCode: 'SA',
    };
    const buyer = { legalName: 'Test Buyer', vatNumber: '399999999900003', street: 'Test Street', buildingNumber: '1234', district: 'Test', city: 'Riyadh', postalCode: '12345' };
    const lines = [{ id: '1', itemName: 'Test Item', quantity: 1, lineExtensionAmount: 100, taxAmount: 15, taxPercent: 15 }];

    // seen-readiness-fixes-task.md P2.3 (ZATCA-06): the six documents ZATCA's
    // compliance check asks for, chained like real ones (ICV 1-6, each PIH the
    // previous document's hash). Notes reference the invoice of their kind.
    const plan = [
      { name: 'standard invoice', type: 'invoice', simplified: false },
      { name: 'standard credit note', type: 'credit_note', simplified: false },
      { name: 'standard debit note', type: 'debit_note', simplified: false },
      { name: 'simplified invoice', type: 'invoice', simplified: true },
      { name: 'simplified credit note', type: 'credit_note', simplified: true },
      { name: 'simplified debit note', type: 'debit_note', simplified: true },
    ] as const;
    let pih = ZATCA_FIRST_PIH;
    const results: { type: string; status?: string; error?: unknown }[] = [];
    for (const [i, p] of plan.entries()) {
      try {
        const uuid = crypto.randomUUID();
        const doc = signZatcaDocument({
          type: p.type,
          simplified: p.simplified,
          invoiceNumber: `TEST-COMPLIANCE-${i + 1}`,
          uuid,
          issueDate: at.date,
          issueTime: at.time,
          icv: i + 1,
          pih,
          seller,
          buyer: p.simplified ? undefined : buyer,
          paymentMeansCode: '10',
          billingReference: p.type === 'invoice' ? undefined : (p.simplified ? 'TEST-COMPLIANCE-4' : 'TEST-COMPLIANCE-1'),
          reason: p.type === 'invoice' ? undefined : 'Compliance test',
          lines,
        }, { privateKeyPem, certificate, signingTime: `${at.date}T${at.time}` });
        pih = doc.invoiceHash;
        const invoiceBase64 = Buffer.from(doc.xml, 'utf8').toString('base64');
        const result = await submitComplianceInvoice({ invoiceHash: doc.invoiceHash, uuid, invoiceBase64 }, auth, zatcaTestEnvironment());
        results.push({ type: p.name, status: result.status });
      } catch (err: any) {
        logger.error({ err, kind: p.name }, '[zatca/run-compliance-tests]');
        results.push({ type: p.name, error: err instanceof ZatcaApiError ? err.body : String(err?.message || err) });
      }
    }

    res.json({ ok: results.length === plan.length && results.every(r => !r.error), results });
  }));
  app.post("/api/zatca/request-production-csid", authenticate, requirePermission('settings.tax'), asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { data: creds } = await supabaseAdmin
      .from('zatca_credentials')
      .select('certificate, private_key_encrypted, secret_encrypted, request_id')
      .eq('tenant_id', tenantId)
      .eq('csid_type', 'compliance')
      .maybeSingle();
    if (!creds?.request_id) return res.status(409).json({ error: 'لا يوجد طلب Compliance CSID مكتمل -- أكمِل الخطوات السابقة أولاً' });

    const { decryptZatcaSecret, encryptZatcaSecret, extractCertificateExpiry } = await import('../zatcaCrypto.ts');
    const { requestProductionCsid, ZatcaApiError } = await import('../zatcaApiClient.ts');

    const auth = { binarySecurityToken: creds.certificate, secret: decryptZatcaSecret(creds.secret_encrypted) };

    try {
      // Deliberately NOT zatcaTestEnvironment() -- ZATCA issues the real
      // Production CSID from its production gateway (.../core) regardless of
      // which test environment the compliance phase used. This was the
      // launch-readiness report's #1 blocker: every CSID this route minted
      // was actually a sandbox credential, which real Clearance/Reporting
      // (already correctly hardcoded to 'production') would reject outright.
      const result = await requestProductionCsid(creds.request_id, auth, 'production');
      const { error } = await supabaseAdmin.from('zatca_credentials').upsert(
        {
          tenant_id: tenantId,
          csid_type: 'production',
          certificate: result.binarySecurityToken,
          private_key_encrypted: creds.private_key_encrypted, // same key pair throughout -- ZATCA re-certifies the same CSR's key, never a new one
          secret_encrypted: encryptZatcaSecret(result.secret),
          request_id: result.requestId,
          expires_at: extractCertificateExpiry(result.binarySecurityToken)?.toISOString() ?? null,
          expiry_alert_sent_at: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tenant_id,csid_type' }
      );
      if (error) return internalError(res, "Error in POST /api/zatca/request-production-csid:", error);

      // Pending CSR row has now been fully promoted (compliance + production
      // both issued from it) -- nothing left to resume from it.
      await supabaseAdmin.from('zatca_pending_csr').delete().eq('tenant_id', tenantId);

      res.json({ ok: true });
    } catch (err: any) {
      if (err instanceof ZatcaApiError) {
        logger.error({ err }, '[zatca/request-production-csid]');
        return res.status(502).json({ error: 'رفضت زاتكا طلب Production CSID', details: err.body });
      }
      internalError(res, "Error in POST /api/zatca/request-production-csid:", err);
    }
  }));
}
