// Salem's inventory tools (seen-salem-actions-inventory-task.md, phase 2). They prepare and check a
// draft and give it back -- they NEVER write: no insert, update, upsert, delete or rpc here (a test reads
// this file). The draft card saves it in the browser, after «احفظ», with the employee's own session and
// RLS, through the same code as the inventory screen (src/services/inventoryCreate.ts).
import { supabaseAdmin } from './supabase-admin.ts';
import { sanitizeForOrFilter } from './assistantToolInput.ts';
import { hasOperationalPermission, logToolCall, type AssistantToolContext } from './assistantToolGuard.ts';
import { missingDraftFields, normalizeDraft, type InventoryDraftInput } from '../shared/inventoryDraft.ts';
import { withoutSwitchedOff } from './assistantControls.ts';

export const NO_CREATE_PERMISSION = 'ما عندك صلاحية تضيف أصناف، كلّم صاحب المحل.';
const IMPORT_FIELDS = ['name', 'price', 'category', 'sku', 'barcode', 'unit', 'conversionRate', 'costPrice', 'taxType', 'minThreshold', 'description', 'ignore'] as const;

/** Items of this shop with the same name, SKU or barcode (a read). */
async function findDuplicates(tenantId: string, d: { name: string; sku?: string; barcode?: string }) {
  const ors = [`name.ilike.${sanitizeForOrFilter(d.name)}`];
  if (d.sku) ors.push(`sku.eq.${sanitizeForOrFilter(d.sku)}`);
  if (d.barcode) ors.push(`barcode.eq.${sanitizeForOrFilter(d.barcode)}`);
  const { data } = await supabaseAdmin
    .from('inventory_items')
    .select('id, name, sku, barcode')
    .eq('tenant_id', tenantId)
    .neq('is_test', true)
    .or(ors.join(','))
    .limit(5);
  return (data ?? []).map((i: any) => ({ name: i.name, sku: i.sku, barcode: i.barcode }));
}

/** The shop's supplier by name (a read). Not found: 'not_found' -- Salem never adds a supplier. */
async function findSupplier(tenantId: string, name: string) {
  const { data } = await supabaseAdmin
    .from('suppliers')
    .select('id, name')
    .eq('tenant_id', tenantId)
    .ilike('name', `%${sanitizeForOrFilter(name)}%`)
    .limit(1);
  const s = (data ?? [])[0];
  return s ? { id: s.id as string, name: s.name as string } : ('not_found' as const);
}

export function buildInventoryDraftTools(ctx: AssistantToolContext, z: any, tool: any) {
  const denied = async (name: string, params: unknown) => {
    if (await hasOperationalPermission(ctx, 'inventory.create')) return null;
    await logToolCall(ctx, name, params, true, 'insufficient_permission');
    return { denied: true, message: NO_CREATE_PERMISSION };
  };

  const draftInventoryItem = tool({
    description: 'جهّز مسودة صنف جديد للمخزون (قماش أو منتج) من وصف الموظف، وتحقق منها. ما تحفظ شي: النظام يسأل الموظف أحفظه؟ وهو يحفظ بكلمة. ترجع missing (الإلزامي الناقص)، وduplicates (أصناف بنفس الاسم أو SKU أو الباركود)، وsupplier.',
    inputSchema: z.object({
      name: z.string().optional().describe('اسم الصنف'),
      kind: z.enum(['fabric', 'product']).optional().describe('fabric: قماش، product: منتج جاهز'),
      pricePerUnit: z.number().optional().describe('سعر البيع للوحدة (للقماش: سعر المتر أو الياردة أو الطاقة حسب الوحدة)'),
      unit: z.enum(['roll', 'bolt', 'meter', 'yard', 'piece', 'spool', 'box']).optional().describe('الوحدة. الافتراضي: طاقة للقماش، قطعة للمنتج'),
      rollContent: z.number().optional().describe('كم ياردة أو متر في الطاقة'),
      contentUnit: z.enum(['yard', 'meter']).optional(),
      fabricWidthCm: z.number().optional(),
      costPrice: z.number().optional(),
      wholesalePrice: z.number().optional(),
      taxType: z.enum(['inclusive', 'exclusive', 'exempt']).optional(),
      minThreshold: z.number().optional(),
      sku: z.string().optional(),
      barcode: z.string().optional(),
      supplierName: z.string().optional().describe('اسم المورد لو ذكره الموظف'),
      openingQuantity: z.number().optional().describe('الكمية اللي عنده الحين، بالوحدة المذكورة (مثل 4 طاقات)'),
      description: z.string().optional(),
      allowDuplicate: z.boolean().optional().describe('true بعد ما يأكد الموظف إنه صنف جديد مع إن فيه واحد بنفس الاسم أو الرمز'),
    }),
    execute: async (input: InventoryDraftInput & { allowDuplicate?: boolean }) => {
      const refused = await denied('draftInventoryItem', input);
      if (refused) return refused;
      await logToolCall(ctx, 'draftInventoryItem', input, false);
      const { allowDuplicate: _allow, ...described } = input;
      const draft = normalizeDraft(described);
      const missing = missingDraftFields(input);
      const duplicates = draft.name ? await findDuplicates(ctx.tenantId, draft) : [];
      let supplier: { id: string; name: string } | 'not_found' | null = null;
      if (input.supplierName?.trim()) {
        supplier = await findSupplier(ctx.tenantId, input.supplierName.trim());
        if (supplier !== 'not_found') { draft.supplierId = supplier.id; draft.supplierName = supplier.name; }
      }
      // The card shows only when Salem has nothing left to ask.
      const ready = missing.length === 0 && (duplicates.length === 0 || input.allowDuplicate === true) && supplier !== 'not_found';
      return { draft, missing, duplicates, supplier, ready };
    },
  });

  const draftInventoryImport = tool({
    description: 'بعد ملخص ملف إكسل من الموظف: ربط الأعمدة اللي ما انعرفت، والقيم الافتراضية للناقص، وتخطي الأسطر الغلط. الأسطر نفسها في متصفح الموظف، وهو اللي يطبّق هذا ويعرض المسودة. ما تحفظ شي.',
    inputSchema: z.object({
      fileId: z.string().describe('رقم الملف من أول سطر في الملخص'),
      columnOverrides: z.record(z.string(), z.enum(IMPORT_FIELDS)).describe('عنوان العمود في الملف ← الحقل، أو description، أو ignore'),
      defaults: z.object({
        unit: z.string().optional(),
        category: z.string().optional(),
        taxType: z.enum(['inclusive', 'exclusive', 'exempt']).optional(),
        price: z.number().optional().describe('سعر واحد للأسطر اللي بدون سعر، لو وافق الموظف'),
      }).describe('قيم للأسطر اللي ناقصها'),
      skipInvalid: z.boolean().describe('تخطي الأسطر الغلط والمكررة وإضافة السليم بس'),
    }),
    execute: async (input: { fileId: string; columnOverrides: Record<string, string>; defaults: Record<string, unknown>; skipInvalid: boolean }) => {
      const refused = await denied('draftInventoryImport', input);
      if (refused) return refused;
      await logToolCall(ctx, 'draftInventoryImport', input, false);
      return { ready: true, ...input };
    },
  });

  // seen-assistant-admin-task.md, phase 3: a tool the founder switched off is not given to the model at all.
  return withoutSwitchedOff({ draftInventoryItem, draftInventoryImport }, ctx.switches);
}
