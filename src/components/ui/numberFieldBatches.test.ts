import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// seen-order-speed-number-fields-task.md, phase 3 (b): the number fields move to NumberField, a batch at a
// time (docs/tasks/reference/seen-number-fields-inventory.md). A file of a batch done holds no
// `type="number"` any more, and uses NumberField (or IconInput's `number`).
const root = resolve(__dirname, '../..');
const BATCHES: Record<string, string[]> = {
  '1 the order': [
    'components/orders/form/OrderMoneyCard.tsx', 'components/orders/form/OrderPieceRow.tsx', 'components/orders/OrderServiceLines.tsx',
    'components/OrderEditDialog.tsx', 'components/orders/form/FabricTotalInput.tsx', 'components/orders/CurtainCalculator.tsx',
    'components/orders/PartialDeliveries.tsx', 'components/orders/SizeMatrixField.tsx',
  ],
  '2 payment and cash': [
    'components/orders/OrderDetailsDrawer.tsx', 'components/orders/OrderPaymentModal.tsx', 'components/pos/PosPaymentSheet.tsx',
    'components/pos/DebtSettleModal.tsx', 'components/pos/LengthQuantityControl.tsx', 'components/pos/PieceQuantityInput.tsx',
    'components/customers/CustomerStatementModal.tsx', 'components/PaymentVoucherModal.tsx', 'components/CashOperationsModal.tsx',
    'components/ShiftManager.tsx', 'components/ShiftClosingModal.tsx', 'components/CreditNotes.tsx',
    'components/quotes/QuoteEditor.tsx', 'components/quotes/QuoteNextSteps.tsx',
  ],
  '3 stock, purchases and cutting': [
    'components/cutting/CuttingComponentsSection.tsx', 'components/CuttingFabricDialog.tsx',
    'components/Inventory/ConvertToRemnantDialog.tsx', 'components/Inventory/ManualConversionModal.tsx',
    'components/Inventory/PrintLabelsDialog.tsx', 'components/Inventory/ProductFormFields.tsx',
    'components/Inventory/ProductVariantsSection.tsx', 'components/Inventory/StockAdjustmentModal.tsx',
    'components/Inventory/StockRollsDialog.tsx', 'components/Inventory/StockTransferModal.tsx',
    'components/Inventory/StockTransferWorkflow.tsx', 'components/Inventory/VariantAttributeBuilder.tsx',
    'components/Inventory/VariantOpeningBalance.tsx', 'components/purchase/ReturnLineQty.tsx', 'components/PurchaseOrders.tsx',
  ],
  '4 settings, customers and staff': [
    'components/AdminTailorCommissions.tsx', 'components/customers/CustomerOrgFields.tsx',
    'components/customers/CustomerPriceLevelFields.tsx', 'components/referral/WithdrawModal.tsx',
    'components/settings/CurtainHemsSetting.tsx', 'components/settings/CustomMeasurementDialog.tsx',
    'components/settings/GarmentFabricDefaultsSetting.tsx', 'components/settings/OfferDialog.tsx',
    'components/settings/OfferKindFields.tsx', 'components/settings/SizeSettingsSetting.tsx',
    'components/settings/tabs/SettingsProfileTab.tsx', 'components/settings/tabs/SettingsTaxTab.tsx',
    'components/staff/StaffCommissionFields.tsx',
  ],
  '5 the platform (super admin)': [
    'components/superadmin/assistant/SettingsTab.tsx', 'components/SaaSSystemSettings.tsx', 'components/superadmin/ActivatePlanModal.tsx',
    'components/superadmin/CouponFormModal.tsx', 'components/superadmin/ExtendTrialModal.tsx', 'components/superadmin/PlanFormModal.tsx',
    // seen-assistant-admin-task.md, phase 2: the assistant centre's number fields.
    'components/superadmin/assistant/CalculatorCard.tsx', 'components/superadmin/assistant/BillCard.tsx',
    'components/superadmin/assistant/PricesCard.tsx', 'components/superadmin/assistant/ShopsTab.tsx',
  ],
};

describe('the number fields, batch by batch', () => {
  for (const [batch, files] of Object.entries(BATCHES)) {
    it(`batch ${batch}: no type="number" left`, () => {
      const left = files.filter((f) => /type=["']number["']/.test(readFileSync(resolve(root, f), 'utf8')));
      expect(left).toEqual([]);
      const without = files.filter((f) => !/NumberField|number=\{\{/.test(readFileSync(resolve(root, f), 'utf8')));
      expect(without).toEqual([]);
    });
  }
});
