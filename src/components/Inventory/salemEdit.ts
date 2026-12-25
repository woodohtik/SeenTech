/**
 * Salem's «عدّل» (seen-salem-actions-inventory-task.md, phase 3): the draft card hands its filled form here
 * and goes to «المخزون», which opens its own add screen with it -- inside the content area, where the add
 * screen's layout belongs. When the item is saved, the card hears it (onSaved) and shows «انضاف ✓».
 */
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

export interface SalemEdit { form: any; onSaved: (item: any) => void }

let pending: SalemEdit | null = null;

export function startSalemEdit(edit: SalemEdit) { pending = edit; }

/** The inventory screen's side: the form handed over, once, and a way to close it. */
export function useSalemEdit() {
  const { key } = useLocation();
  const [edit, setEdit] = useState<SalemEdit | null>(null);
  useEffect(() => {
    if (!pending) return;
    setEdit(pending);
    pending = null;
  }, [key]);
  return { edit, clear: () => setEdit(null) };
}
