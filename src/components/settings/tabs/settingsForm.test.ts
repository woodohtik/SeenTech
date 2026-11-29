import { describe, expectTypeOf, it } from 'vitest';
import type { SettingsFormValues } from './settingsForm';

// seen-split-large-files-task.md, wave C: the settings tabs name the form's
// values SettingsFormValues. It must be exactly the type useForm infers in
// Settings.tsx -- the type the checker printed when the tabs were moved out.
type Inferred = { name: string; address: string; commercialRegister: string; inventoryStrategy: "decentralized" | "centralized"; phone?: string | undefined; city?: string | undefined; postalCode?: string | undefined; logoUrl?: string | undefined; currencySymbol?: string | undefined; measurementUnit?: "inch" | "cm" | undefined; fabricEstimate?: { wasteCm: unknown; defaultWidthCm: unknown; narrowWidthCm: unknown; } | undefined; taxSettings?: { enabled: boolean; vatRate: unknown; trn?: string | undefined; legalName?: string | undefined; tailoringTaxType?: "exclusive" | "inclusive" | "exempt" | undefined; } | undefined; notificationSettings?: { lowStock?: boolean | undefined; newOrder?: boolean | undefined; dailyClose?: boolean | undefined; tomorrowDelivery?: boolean | undefined; } | undefined; };

describe('SettingsFormValues', () => {
  it('is the settings form type, exactly', () => {
    expectTypeOf<SettingsFormValues>().toEqualTypeOf<Inferred>();
  });
});
