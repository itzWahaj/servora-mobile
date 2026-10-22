import { create } from "zustand";
import { fetchRestaurantStatus, type RestaurantStatus } from "@/lib/api";

interface RestaurantState {
  restaurant: RestaurantStatus | null;
  isLoading: boolean;
  error: string | null;
  lastFetchedAt: number | null;
  fetchStatus: (opts?: { force?: boolean }) => Promise<void>;
  /** Convenience: null while unknown, then mirrors backend */
  isAcceptingOrders: boolean | null;
}

export const useRestaurantStore = create<RestaurantState>((set, get) => ({
  restaurant: null,
  isLoading: false,
  error: null,
  lastFetchedAt: null,
  isAcceptingOrders: null,

  fetchStatus: async (opts) => {
    const { lastFetchedAt, isLoading } = get();
    if (
      !opts?.force &&
      lastFetchedAt &&
      Date.now() - lastFetchedAt < 5_000 &&
      get().restaurant
    ) {
      return;
    }
    if (isLoading) return;

    set({ isLoading: true, error: null });
    try {
      const restaurant = await fetchRestaurantStatus();
      set({
        restaurant,
        isAcceptingOrders: restaurant?.is_accepting_orders ?? null,
        isLoading: false,
        error: null,
        lastFetchedAt: Date.now(),
      });
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not load store status";
      set({
        isLoading: false,
        error: message,
      });
    }
  },
}));
