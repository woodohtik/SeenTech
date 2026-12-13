import type express from 'express';
import { authenticate } from "../middleware/authMiddleware.ts";
import { requirePermission } from '../middleware/requirePermission.ts';
import { internalError } from '../http';

// Read with the service role, so the route asks for the stock screen's key
// (seen-permissions-audit-2026-12-10-task.md): a tailor gets 403.
export function registerInventoryAdjustmentRoutes(app: express.Express) {
  app.get("/api/inventory-adjustments", authenticate, requirePermission('inventory.view'), async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      if (!tenantId) {
        return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      const { data, error } = await supabaseAdmin
        .from("inventory_adjustments")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });

      if (error) {
        return internalError(res, "Error in GET /api/inventory-adjustments:", error);
      }

      res.json(data || []);
    } catch (err: any) {
      internalError(res, "Error in GET /api/inventory-adjustments:", err);
    }
  });
  app.get("/api/inventory-adjustments/:id/items", authenticate, requirePermission('inventory.view'), async (req: any, res) => {
    try {
      const tenantId = req.user?.tenantId;
      const { id } = req.params;
      if (!tenantId) {
        return res.status(401).json({ error: 'Unauthorized: No tenant ID found' });
      }

      const { supabaseAdmin } = await import("../supabase-admin.ts");
      
      // Security check: verify parent adjustment belongs to this tenant
      const { data: parentAdj, error: parentErr } = await supabaseAdmin
        .from("inventory_adjustments")
        .select("tenant_id")
        .eq("id", id)
        .maybeSingle();

      if (parentErr || !parentAdj) {
        return res.status(404).json({ error: "Adjustment not found" });
      }

      if (parentAdj.tenant_id !== tenantId) {
        return res.status(403).json({ error: "Forbidden: Access denied" });
      }

      const { data, error } = await supabaseAdmin
        .from("adjustment_items")
        .select("*")
        .eq("adjustment_id", id);

      if (error) {
        return internalError(res, "Error in GET /api/inventory-adjustments/:id/items:", error);
      }

      res.json(data || []);
    } catch (err: any) {
      internalError(res, "Error in GET /api/inventory-adjustments/:id/items:", err);
    }
  });
}
