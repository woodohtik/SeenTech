import { useCallback, useEffect, useState } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase/client";
import { handleFirestoreError, OperationType } from "../../lib/appErrors";
import { getCachedInventory } from "../../lib/offline/cacheSync";
import { isNetworkFailure } from "../../lib/offline/outbox";
import { decodeInventoryDescription } from "../../utils/b2bHelper";
import { useRealtimeSync } from "../../hooks/useRealtimeSync";
import type { Branch, BranchInventory, InventoryItem } from "../../types";

/*
 * seen-split-large-files-task.md, wave D: what the inventory screen loads --
 * the products (react-query, the device's copy first, realtime patches),
 * the branches and the branch stock, each with its realtime channel --
 * moved out of InventoryManager.tsx as it was, with the same queries and
 * the same timing. Pinned by useInventoryData.test.tsx.
 */

export function useInventoryData({
  tenantId,
  refreshCounter,
  queryClient,
  toastWarning,
  t,
}: {
  tenantId: string;
  refreshCounter: number;
  queryClient: QueryClient;
  toastWarning: (...args: any[]) => void;
  t: any;
}) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchStock, setBranchStock] = useState<
    Record<string, BranchInventory[]>
  >({});

  // Fetch Master Catalog
  const mapInventoryData = useCallback((d: any) => {
    const meta = decodeInventoryDescription(d.description);
    return {
      ...d,
      nameEn: d.name_en,
      minThreshold: d.min_threshold,
      pricePerUnit: d.price_per_unit,
      wholesalePrice: d.wholesale_price == null ? 0 : Number(d.wholesale_price),
      isService: !!d.is_service,
      addsToUrgent: !!d.adds_to_urgent,
      trackRolls: !!d.track_rolls,
      costPrice: meta.costPrice || 0,
      taxType: meta.taxType || "exclusive",
      productDescription: meta.originalDescription || d.description || "",
      baseUnit: d.base_unit,
      conversionRate: d.conversion_rate,
      contentUnit: d.content_unit,
      mainImage:
        Array.isArray(d.images) && d.images.length > 0
          ? d.images[0]?.url || d.images[0]
          : undefined,
      collarType: d.collar_type,
      cuffType: d.cuff_type,
      pocketType: d.pocket_type,
      chestStyle: d.chest_style,
      showInPos: d.show_in_pos !== false,
      updatedAt: d.updated_at,
    };
  }, []);

  // Phase 3 of seen-offline-coverage-and-performance-task.md: items now
  // come from react-query. getCachedInventory is async (Dexie/IndexedDB),
  // so it can't seed a synchronous `initialData`; the effect below seeds
  // it via setQueryData as soon as that resolves, and the realtime
  // subscription below patches the same query cache directly instead of a
  // local setItems, so a single INSERT/UPDATE/DELETE payload still updates
  // the screen instantly with no extra network round trip.
  const inventoryQueryKey = ['inventory_items', tenantId, refreshCounter];
  const itemsQuery = useQuery<InventoryItem[]>({
    queryKey: inventoryQueryKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("inventory_items")
        .select("*")
        .eq("tenant_id", tenantId);
      if (error) throw error;
      return data.map(mapInventoryData) as InventoryItem[];
    },
    enabled: !!tenantId,
    staleTime: 30_000,
  });
  const items = itemsQuery.data ?? [];
  const loading = itemsQuery.isLoading;

  useEffect(() => {
    if (!tenantId || queryClient.getQueryData(inventoryQueryKey)) return;
    getCachedInventory(tenantId).then(cached => {
      if (cached.length && !queryClient.getQueryData(inventoryQueryKey)) {
        queryClient.setQueryData(inventoryQueryKey, cached);
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, refreshCounter]);

  useEffect(() => {
    if (!itemsQuery.error) return;
    if (isNetworkFailure(itemsQuery.error)) {
      if (items.length) {
        toastWarning(t('offline.showing_cached_inventory', 'يتم عرض المخزون المخزَّن من آخر اتصال، قد لا يكون محدَّثاً.'));
      }
    } else {
      handleFirestoreError(itemsQuery.error, OperationType.LIST, "inventory");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsQuery.error]);

  useRealtimeSync("inventory_items", tenantId, (payload) => {
    if (payload.eventType === "INSERT") {
      const newItem = mapInventoryData(payload.new);
      queryClient.setQueryData(inventoryQueryKey, (prev: InventoryItem[] = []) => [newItem, ...prev]);
    } else if (payload.eventType === "UPDATE") {
      const updatedItem = mapInventoryData(payload.new);
      queryClient.setQueryData(inventoryQueryKey, (prev: InventoryItem[] = []) => {
        const index = prev.findIndex((i) => i.id === updatedItem.id);
        if (index >= 0) {
          const arr = [...prev];
          arr[index] = updatedItem;
          return arr;
        }
        return [updatedItem, ...prev];
      });
    } else if (payload.eventType === "DELETE") {
      queryClient.setQueryData(inventoryQueryKey, (prev: InventoryItem[] = []) => prev.filter((i) => i.id !== payload.old.id));
    }
  });

  // Fetch Branches
  useEffect(() => {
    if (!tenantId) return;

    const fetchBranches = async () => {
      const { data, error } = await supabase
        .from("branches")
        .select("*")
        .eq("tenant_id", tenantId);

      if (error) {
        handleFirestoreError(error, OperationType.LIST, "branches");
      } else {
        setBranches(data as Branch[]);
      }
    };

    fetchBranches();

    const channel = supabase
      .channel("branches-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "branches",
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          fetchBranches();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId]);

  // Fetch Branch Stock
  useEffect(() => {
    if (!tenantId) return;

    const fetchBranchStock = async () => {
      const { data, error } = await supabase
        .from("branch_inventory")
        .select("*")
        .eq("tenant_id", tenantId);

      if (error) {
        handleFirestoreError(error, OperationType.LIST, "branch_inventory");
      } else {
        const stock: Record<string, BranchInventory[]> = {};
        (data as any[]).forEach((item) => {
          const mapped: BranchInventory = {
            id: item.id,
            branchId: item.branch_id,
            itemId: item.item_id,
            quantity: item.quantity,
            tenantId: item.tenant_id,
            updatedAt: item.updated_at,
          };
          if (!stock[mapped.itemId]) stock[mapped.itemId] = [];
          stock[mapped.itemId].push(mapped);
        });
        setBranchStock(stock);
      }
    };

    fetchBranchStock();

    const channel = supabase
      .channel("branch-inventory-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "branch_inventory",
          filter: `tenant_id=eq.${tenantId}`,
        },
        () => {
          fetchBranchStock();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tenantId, refreshCounter]);

  return { branches, setBranches, branchStock, setBranchStock, mapInventoryData, inventoryQueryKey, itemsQuery, items, loading };
}
