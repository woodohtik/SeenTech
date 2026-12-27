import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase/client';

/** The shop's suppliers by name, for the add screen's supplier choice (moved from AddItemModal.tsx). */
export function useSuppliersList(tenantId: string) {
  const [suppliersList, setSuppliersList] = useState<any[]>([]);
  useEffect(() => {
    const fetchSuppliers = async () => {
      const { data } = await supabase
        .from("suppliers")
        .select("id, name")
        .eq("tenant_id", tenantId)
        .order("name", { ascending: true });
      if (data) {
        setSuppliersList(data);
      }
    };
    fetchSuppliers();
  }, [tenantId]);
  return suppliersList;
}
