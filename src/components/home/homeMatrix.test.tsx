// @vitest-environment jsdom
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import data from './homeMatrix.json';
import permissions from '../../shared/permissionsMatrix.json';

/**
 * seen-role-readings-gaps-task.md, phase 3: each job's «الرئيسية», read from
 * one data file (homeMatrix.json: the study's section 4 table, the cards that
 * show each reading, and every difference with its reason). The real chooser
 * (Dashboard) and homes, each job with its default permissions; the cards are
 * markers, their data a stand-in.
 */
type Matrix = {
  roles: Record<string, { staffRole: string; permissionsOf: string; home: string | null }>;
  study: Record<string, Record<string, string>>;
  cards: Record<string, string[]>;
  notOnHome: Record<string, Record<string, string>>;
  beyondTable: Record<string, Record<string, string>>;
};
const m = data as Matrix;
const defaults = permissions.roles as Record<string, string[]>;

let role = 'owner';
let perms: string[] = [];
const { card, raw } = vi.hoisted(() => ({
  card: (name: string) => () => React.createElement('div', { 'data-card': name }),
  raw: {
    today: '', due_today: { ids: [], ready: 0 }, ready_due_today: { ids: [], remaining: 0 }, late: { ids: [], by_tailor: [] },
    ready_not_collected: { ids: [], remaining: 0, days: 3 }, collect_on_delivery: { ids: [], remaining: 0 }, workshop_load: [],
  },
}));

vi.mock('../../contexts/StaffContext', () => ({ useStaff: () => ({ currentStaff: { id: 's', role } }) }));
vi.mock('../../hooks/usePermissions', () => ({ usePermissions: () => ({ hasPermission: (p: string) => perms.includes(p) }) }));
vi.mock('../../services/verticalService', () => ({ isOrdersModuleOn: () => true }));
vi.mock('../../hooks/useVerticalConfig', () => ({ useVerticalConfig: () => ({ modules: {}, workflowStages: [] }) }));
vi.mock('../../lib/direction', () => ({ useDirection: () => ({ dir: 'rtl' }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'ar' } }) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { name: 'محل' } }) }));
vi.mock('../Header', () => ({ default: ({ children }: { children?: React.ReactNode }) => <header>{children}</header> }));
vi.mock('../PageSkeleton', () => ({ default: () => null }));
vi.mock('../ui/StatCard', () => ({ StatCard: ({ id }: { id: string }) => <div data-card={id === 'home-supplier-dues' ? 'supplier_dues' : id === 'home-returns-month' ? 'returns' : id} /> }));
vi.mock('./ReferralButton', () => ({ ReferralButton: () => null }));
vi.mock('./owner/NotificationsBell', () => ({ NotificationsBell: () => null }));
vi.mock('./owner/DeleteTestDataButton', () => ({ DeleteTestDataButton: () => null }));
vi.mock('./owner/SubscriptionNotice', () => ({ SubscriptionNotice: () => null }));
vi.mock('./owner/OwnerRevenueSection', () => ({ OwnerRevenueSection: card('revenue_chart') }));
vi.mock('./owner/OwnerCards', () => ({
  TodayVsLastWeekCard: card('today_vs_last_week'), CollectedTodayCard: card('collected_today'), LateOrdersCard: card('late_orders'),
  ProfitMarginCard: card('profit_margin'), BranchComparisonCard: card('branch_comparison'),
}));
vi.mock('./cards/DueTodayCard', () => ({ DueTodayCard: card('due_today') }));
vi.mock('./cards/TodayAppointmentsCard', () => ({ TodayAppointmentsCard: card('appointments') }));
vi.mock('./cards/LateByTailorCard', () => ({ LateByTailorCard: card('late_by_tailor') }));
vi.mock('./cards/ReadyNotCollectedCard', () => ({ ReadyNotCollectedCard: card('ready_not_collected') }));
vi.mock('./cards/WorkshopLoadCard', () => ({ WorkshopLoadCard: card('workshop_load') }));
vi.mock('./cards/TodaySalesCard', () => ({ TodaySalesCard: card('today_sales') }));
vi.mock('./cards/TodayShiftsCard', () => ({ TodayShiftsCard: card('today_shifts') }));
vi.mock('./cards/MoneyByMethodCard', () => ({ MoneyByMethodCard: card('money_by_method') }));
vi.mock('./cards/ShiftDifferencesCard', () => ({ ShiftDifferencesCard: card('shift_differences') }));
vi.mock('./cards/VatDueCard', () => ({ VatDueCard: card('vat_due') }));
vi.mock('./cards/DebtAgingCard', () => ({ DebtAgingCard: card('debt_aging') }));
vi.mock('./cards/CommissionsCard', () => ({ CommissionsCard: card('commissions') }));
vi.mock('./cards/WarehouseCards', () => ({
  LowStockCard: card('low_stock'), FabricNeedCard: card('fabric_need'), AwaitingReceiptCard: card('awaiting_receipt'),
  LastStockTakeCard: card('last_stocktake'), PendingTransfersCard: card('pending_transfers'), RemnantsCard: card('remnants'),
}));
vi.mock('./openOrderReadings', async (actual) => ({
  ...(await actual<typeof import('./openOrderReadings')>()),
  useOpenOrderReadings: (t: string) => ({ data: t ? { raw, orders: new Map(), tailorNames: new Map() } : undefined }),
}));
vi.mock('./useHomeData', () => ({ useTodayMoney: (t: string) => ({ data: t ? {} : undefined }), useTodayShifts: (t: string) => ({ data: t ? [] : undefined }) }));
vi.mock('./useAccountantData', () => ({ useAccountantData: (t: string) => ({ data: t ? { returns: { amount: 0, count: 0 }, supplierDues: 0 } : undefined }) }));
vi.mock('./useWarehouseData', () => ({ useWarehouseData: (t: string) => ({ data: t ? {} : undefined }) }));
vi.mock('./owner/ownerReadings', async (actual) => ({
  ...(await actual<typeof import('./owner/ownerReadings')>()),
  useTodayVsLastWeek: (t: string) => ({ data: t ? { today: {}, lastWeek: {}, change: null } : undefined }),
  useBranchComparison: (t: string) => ({ data: t ? [{ id: 'a' }, { id: 'b' }] : undefined }),
}));
vi.mock('../reports/useReportsData', () => ({ useReportsData: (_t: string, on: boolean) => ({ data: on ? { orders: [], purchaseOrders: [], shiftPayouts: [] } : undefined }) }));

import Dashboard from '../Dashboard';
afterEach(() => cleanup());

const isTick = (cell: string | undefined) => !!cell && cell.startsWith('✓');

describe('each job\'s «الرئيسية» against the study\'s section 4', () => {
  it('the data file: eight jobs, every reading marked for each, a card list for each', () => {
    expect(Object.keys(m.roles)).toHaveLength(8);
    for (const [reading, row] of Object.entries(m.study)) {
      expect(Object.keys(row).sort(), reading).toEqual(Object.keys(m.roles).sort());
      expect(m.cards[reading], reading).toBeDefined();
    }
  });

  for (const [job, spec] of Object.entries(m.roles)) {
    it(job, () => {
      const own = defaults[spec.permissionsOf];
      expect(own, job).toBeDefined();
      if (!spec.home) {
        // No «الرئيسية»: they start where they work («نقطة البيع», «شغلي»), and read their figures there.
        expect(own).not.toContain('dashboard.view');
        return;
      }
      expect(own).toContain('dashboard.view');
      role = spec.staffRole;
      perms = own;
      render(<Dashboard tenantId="T" />);
      expect(document.querySelector(`[data-testid="${spec.home}-home"]`), `${job} opens the ${spec.home} home`).toBeTruthy();
      const shown = new Set([...document.querySelectorAll('[data-card]')].map((e) => e.getAttribute('data-card')!));

      const skipped = m.notOnHome[job] ?? {};
      const ticks = Object.keys(m.study).filter((r) => isTick(m.study[r][job]) && !(r in skipped));
      // Every ✓ of the study is a card on the home...
      for (const reading of ticks) {
        expect(m.cards[reading].some((c) => shown.has(c)), `${job}: «${reading}» on the home`).toBe(true);
      }
      // ...and every card is a ✓, or a part of the study's own section for the job.
      const allowed = new Set([...ticks.flatMap((r) => m.cards[r]), ...Object.keys(m.beyondTable[job] ?? {})]);
      expect([...shown].filter((c) => !allowed.has(c)), `${job}: cards the study does not give them`).toEqual([]);
      // A difference is a real one: what notOnHome lists is a ✓, and not on the home.
      for (const reading of Object.keys(skipped)) {
        expect(isTick(m.study[reading][job]), `${job}: «${reading}» is a ✓`).toBe(true);
        expect(m.cards[reading].filter((c) => shown.has(c) && !ticks.some((r) => m.cards[r].includes(c))), `${job}: «${reading}» not on the home`).toEqual([]);
      }
    });
  }
});
