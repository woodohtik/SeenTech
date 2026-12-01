import { useContext, useMemo } from 'react';
import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { useVerticalConfig } from './useVerticalConfig';
import { loadStyleOptions, styleOptionsQueryKey } from '../lib/styleOptionsLoad';
import { resolveStyleOptions, type StyleGroup, type StyleGroupRow, type StyleOptionRow } from '../constants/styleOptions';

/** For a page outside the app's provider (the customer's link): nothing is read. */
const STANDALONE_CLIENT = new QueryClient();
const NO_GROUPS: readonly StyleGroupRow[] = [];

/**
 * The shop's tailoring options (seen-measurement-templates-task.md, phase 5):
 * read once per shop, shared by the picker, the settings and the displays.
 * The customer's link passes the rows it received instead -- and the groups
 * the shop hid (seen-splash-pickers-style-groups-google-signup-task.md, phase 4).
 */
export function useStyleOptions(given?: readonly StyleOptionRow[], givenGroups?: readonly StyleGroupRow[]): { groups: StyleGroup[]; rows: StyleOptionRow[]; reload: () => unknown } {
  const { tenantId } = useVerticalConfig();
  const client = useContext(QueryClientContext);
  const query = useQuery({
    queryKey: styleOptionsQueryKey(tenantId),
    queryFn: () => loadStyleOptions(tenantId!),
    enabled: !!tenantId && !given,
    staleTime: 60_000,
  }, client ?? STANDALONE_CLIENT);
  const source = given ?? query.data?.rows;
  const groupSource = given ? (givenGroups ?? NO_GROUPS) : query.data?.groupRows;
  const rows = useMemo(() => (source ?? []) as StyleOptionRow[], [source]);
  const groups = useMemo(() => resolveStyleOptions(rows, groupSource), [rows, groupSource]);
  return { groups, rows, reload: query.refetch };
}
