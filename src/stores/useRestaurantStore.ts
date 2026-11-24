import { create } from "zustand";
import {
  fetchPaymentMethods,
  fetchRestaurantStatus,
  type RestaurantStatus,
} from "@/lib/api";
import type { PaymentMethod, PaymentMethodDetails } from "@/types";

interface RestaurantState {
  restaurant: RestaurantStatus | null;
  paymentMethods: PaymentMethod[];
  paymentMethodDetails: Partial<Record<PaymentMethod, PaymentMethodDetails>>;
  isLoading: boolean;
  error: string | null;
  lastFetchedAt: number | null;
  fetchStatus: (opts?: { force?: boolean }) => Promise<void>;
  /** Convenience: null while unknown, then mirrors backend */
  isAcceptingOrders: boolean | null;
}

export const useRestaurantStore = create<RestaurantState>((set, get) => ({
  restaurant: null,
  paymentMethods: ["cod"],
  paymentMethodDetails: {},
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
      const [restaurant, payments] = await Promise.all([
        fetchRestaurantStatus(),
        fetchPaymentMethods(),
      ]);
      set({
        restaurant,
        paymentMethods: payments.methods,
        paymentMethodDetails: payments.details,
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
