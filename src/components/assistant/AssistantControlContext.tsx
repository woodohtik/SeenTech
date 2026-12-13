import { createContext, useContext } from 'react';

/**
 * The assistant's open state, for a launcher outside the floating button
 * (seen-assistant-button-sales-side-task.md): Layout provides it around the
 * page. `available` is SeenAIFab's own rule for showing its launcher.
 */
export interface AssistantControl {
  open: boolean;
  setOpen: (open: boolean) => void;
  available: boolean;
}

export const AssistantControlContext = createContext<AssistantControl>({ open: false, setOpen: () => {}, available: false });

export const useAssistantControl = () => useContext(AssistantControlContext);
