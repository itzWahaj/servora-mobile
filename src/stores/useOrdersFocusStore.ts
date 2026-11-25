import { create } from "zustand";

/**
 * Deep-link / payment-recovery handoff: focus a specific order on the Orders tab.
 */
type OrdersFocusState = {
  focusOrderId: number | null;
  setFocusOrderId: (id: number | null) => void;
  consumeFocusOrderId: () => number | null;
};

export const useOrdersFocusStore = create<OrdersFocusState>((set, get) => ({
  focusOrderId: null,
  setFocusOrderId: (id) => set({ focusOrderId: id }),
  consumeFocusOrderId: () => {
    const id = get().focusOrderId;
    if (id != null) set({ focusOrderId: null });
    return id;
  },
}));
