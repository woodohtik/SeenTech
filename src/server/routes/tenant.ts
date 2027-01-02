import type express from 'express';
import { authenticate } from "../middleware/authMiddleware.ts";
import { requirePermission, hasPermission, taxFingerprint } from '../middleware/requirePermission.ts';
import { logger } from "../logger.ts";
import { isValidMeasurementUnit } from "../../utils/measurementUnits.ts";
import { normalizeFabricEstimateSettings } from "../../utils/fabricEstimate.ts";
import { resolveTaxSettings } from "../../utils/taxSettings.ts";
import { asyncHandler, internalError } from '../http';
import { registerBillingRoutes } from './billing.ts';

export function registerTenantRoutes(app: express.Express) {
  registerBillingRoutes(app); // the shop pays Seen online (seen-moyasar-payments-task.md)
  // Example Protected Route: Accessible by Owners and Admins (and managers for GET)
  app.get("/api/tenant/settings", authenticate, requirePermission('settings.view'), async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { data: tenant, error } = await supabaseAdmin
        .from("tenants")
        .select("*")
        .eq("id", tenantId)
        .maybeSingle();

      if (error || !tenant) {
        return res.status(404).json({ error: "Tenant not found" });
      }

      let parsedMeta: any = {};
      if (tenant.legacy_id && tenant.legacy_id.startsWith("{")) {
        try {
          parsedMeta = JSON.parse(tenant.legacy_id);
        } catch (e) {
          logger.warn({ err: e }, "Failed to parse tenant.legacy_id JSON");
        }
      }

      // tenants.tax_settings (migration 20261230000000) is the source; legacy_id
      // only for an older database. One reading: src/utils/taxSettings.ts.
      const rawTax = (tenant.tax_settings && typeof tenant.tax_settings === 'object')
        ? tenant.tax_settings
        : (parsedMeta.tax_settings || parsedMeta);
      const taxSettings = resolveTaxSettings({ ...tenant, tax_settings: null }, rawTax);

      const notificationSettings = rawTax?.notificationSettings || parsedMeta?.notificationSettings || {
        lowStock: true,
        newOrder: true,
        dailyClose: true,
        tomorrowDelivery: true
      };

      res.json({
        name: tenant.name || '',
        phone: tenant.phone || '',
        address: tenant.address || '',
        commercialRegister: tenant.commercial_register || '',
        city: tenant.city || '',
        postalCode: tenant.postal_code || '',
        logoUrl: tenant.logo_url || '',
        measurementUnit: isValidMeasurementUnit(tenant.measurement_unit) ? tenant.measurement_unit : 'inch',
        fabricEstimate: normalizeFabricEstimateSettings(tenant.fabric_estimate_settings),
        taxSettings,
        notificationSettings
      });
    } catch (err: any) {
      internalError(res, "Error in GET /api/tenant/settings:", err);
    }
  });
  // seen-open-verticals-task.md, wave 1: a fabric store's POS step for lengths --
  // its own route, because /api/tenant/settings rewrites every field of the shop.
  app.post("/api/tenant/pos-length-step", authenticate, requirePermission('settings.edit'), asyncHandler(async (req: any, res) => {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });
    const { supabaseAdmin } = await import("../supabase-admin.ts");
    const { savePosLengthStep } = await import("../posLengthStep.ts");
    const result = await savePosLengthStep({
      update: async (id, patch) => supabaseAdmin.from('tenants').update(patch).eq('id', id),
    }, tenantId, req.body?.step);
    if (!result.ok) return res.status(result.error === 'invalid_step' ? 400 : 500).json({ error: result.error === 'invalid_step' ? 'خطوة الطول غير صالحة' : 'تعذّر الحفظ' });
    res.json({ step: result.step });
  }));
  app.post("/api/tenant/settings", authenticate, requirePermission('settings.edit'), async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });
      }

      const data = req.body;
      if (!data) {
        return res.status(400).json({ error: "Missing body data" });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");

      // Format phone number to Saudi style if needed
      const formatSaudiPhone = (phone: string) => {
        let cleaned = phone.replace(/\D/g, '');
        if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
        if (cleaned.startsWith('966')) cleaned = cleaned.substring(3);
        if (cleaned.length === 9) return `+966${cleaned}`;
        return phone;
      };

      // seen-deep-technical-audit.md Medium tier: vatRate had a real Zod check
      // client-side (src/lib/validations.ts settingsSchema, 0-100) but nothing
      // re-checked it server-side -- a direct API call bypassing that form
      // could still write a garbage default_tax_rate (no CHECK constraint on
      // that column either). Scoped to just this field rather than pulling in
      // the whole client-facing schema, which depends on the i18n t() helper
      // for its messages.
      // Security audit 2026-11-22 S-09: the tax switch is a real boolean.
      // "false" (a string) used to read as true in the permission check and
      // as false where the tax is applied -- turning the tax off without
      // settings.tax. Anything that is not a boolean is refused.
      if (data.taxSettings?.enabled !== undefined && typeof data.taxSettings.enabled !== 'boolean') {
        return res.status(400).json({ error: 'قيمة تفعيل الضريبة غير صالحة' });
      }
      if (data.taxSettings?.vatRate !== undefined) {
        const vatRate = Number(data.taxSettings.vatRate);
        if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) {
          return res.status(400).json({ error: 'نسبة الضريبة يجب أن تكون رقماً بين 0 و 100' });
        }
      }

      if (data.measurementUnit !== undefined && !isValidMeasurementUnit(data.measurementUnit)) {
        return res.status(400).json({ error: 'وحدة القياس يجب أن تكون سم أو إنش' });
      }

      const tax_settings = {
        ...data.taxSettings,
        notificationSettings: data.notificationSettings
      };

      const updatePayload: any = {
        name: data.name,
        phone: data.phone ? formatSaudiPhone(data.phone) : '',
        address: data.address,
        commercial_register: data.commercialRegister,
        city: data.city,
        postal_code: data.postalCode,
        inventory_strategy: 'decentralized',
        logo_url: data.logoUrl,
        vat_number: data.taxSettings?.trn || '',
        is_tax_enabled: Boolean(data.taxSettings?.enabled),
        default_tax_rate: data.taxSettings?.vatRate || 15,
        // The settings document goes to tenants.tax_settings; the database trigger
        // tenants_tax_settings_sync copies it to legacy_id for older app versions
        // (migration 20261230000000 -- apply it before this code).
        tax_settings,
        updated_at: new Date().toISOString()
      };

      if (data.measurementUnit !== undefined) {
        updatePayload.measurement_unit = data.measurementUnit;
      }

      if (data.fabricEstimate !== undefined) {
        const fe = data.fabricEstimate || {};
        const inRange = (v: unknown, min: number, max: number) => {
          const n = Number(v);
          return Number.isFinite(n) && n >= min && n <= max;
        };
        if (!inRange(fe.wasteCm, 0, 200) || !inRange(fe.defaultWidthCm, 50, 400) || !inRange(fe.narrowWidthCm, 50, 400)) {
          return res.status(400).json({ error: 'أرقام حساب القماش غير صالحة' });
        }
        const { roundToCm: _roundToCm, ...stored } = normalizeFabricEstimateSettings(fe);
        updatePayload.fabric_estimate_settings = stored;
      }

      // seen-permissions-fix-task.md Phase 3: the screen sends the tax document
      // on every save; actually changing it needs settings.tax.
      const { data: currentTax } = await supabaseAdmin
        .from("tenants")
        .select("vat_number, is_tax_enabled, default_tax_rate, tax_settings")
        .eq("id", tenantId)
        .maybeSingle();
      const taxChanged = taxFingerprint(currentTax || {}) !== taxFingerprint(updatePayload);
      if (taxChanged && !(await hasPermission(req, 'settings.tax'))) {
        return res.status(403).json({ error: 'forbidden', permission: 'settings.tax' });
      }

      const { error } = await supabaseAdmin
        .from("tenants")
        .update(updatePayload)
        .eq("id", tenantId);

      if (error) {
        return internalError(res, "Error in POST /api/tenant/settings:", error);
      }

      res.json({ success: true });
    } catch (err: any) {
      internalError(res, "Error in POST /api/tenant/settings:", err);
    }
  });
}
