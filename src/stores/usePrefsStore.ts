import { create } from "zustand";
import type { OrderType } from "@/types";
import { persistGetJson, persistSetJson } from "@/lib/persist";

const KEY = "fl_prefs_v1";

export type MenuFilter =
  | "all"
  | "featured"
  | "favorites"
  | "under500"
  | "fast"
  | "spicy";

interface PrefsState {
  recentSearches: string[];
  orderType: OrderType;
  riderTip: number;
  kitchenNotes: string;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  setOrderType: (t: OrderType) => void;
  setRiderTip: (n: number) => void;
  setKitchenNotes: (n: string) => void;
}

type Stored = Pick<
  PrefsState,
  "recentSearches" | "orderType" | "riderTip" | "kitchenNotes"
>;

async function save(state: PrefsState) {
  const payload: Stored = {
    recentSearches: state.recentSearches,
    orderType: state.orderType,
    riderTip: state.riderTip,
    kitchenNotes: state.kitchenNotes,
  };
  await persistSetJson(KEY, payload);
}

export const usePrefsStore = create<PrefsState>((set, get) => ({
  recentSearches: [],
  orderType: "delivery",
  riderTip: 0,
  kitchenNotes: "",
  hydrated: false,

  hydrate: async () => {
    const stored = await persistGetJson<Stored>(KEY);
    if (stored) {
      set({
        recentSearches: stored.recentSearches ?? [],
        orderType: stored.orderType === "pickup" ? "pickup" : "delivery",
        riderTip: Number(stored.riderTip) || 0,
        kitchenNotes: stored.kitchenNotes ?? "",
        hydrated: true,
      });
    } else {
      set({ hydrated: true });
    }
  },

  addRecentSearch: (q) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    const next = [
      trimmed,
      ...get().recentSearches.filter(
        (s) => s.toLowerCase() !== trimmed.toLowerCase()
      ),
    ].slice(0, 8);
    set({ recentSearches: next });
    void save(get());
  },

  clearRecentSearches: () => {
    set({ recentSearches: [] });
    void save(get());
  },

  setOrderType: (t) => {
    set({ orderType: t });
    void save(get());
  },

  setRiderTip: (n) => {
    set({ riderTip: Math.max(0, n) });
    void save(get());
  },

  setKitchenNotes: (n) => {
    set({ kitchenNotes: n });
    void save(get());
  },
}));
