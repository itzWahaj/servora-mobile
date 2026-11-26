import { create } from "zustand";
import {
  Address,
  CartItem,
  CustomerOrder,
  OrderStatus,
  OrderType,
  PaymentMethod,
} from "@/types";
import {
  createOrder,
  fetchActiveOrders,
  fetchOrderDetail,
  fetchOrders,
  getAccessToken,
  PaymentInitiateError,
  rateOrder as apiRateOrder,
} from "@/lib/api";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { useMenuStore } from "@/stores/useMenuStore";
import { useCartStore } from "@/stores/useCartStore";

const ACTIVE: OrderStatus[] = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "out_for_delivery",
];

interface OrderState {
  /** Primary (most recent) active order — kept for live sync helpers. */
  activeOrder: CustomerOrder | null;
  /** All in-kitchen / in-transit orders. */
  activeOrders: CustomerOrder[];
  pastOrders: CustomerOrder[];
  isLoading: boolean;
  isPlacing: boolean;
  error: string | null;
  lastFetchedAt: number | null;
  /** WebSocket / polling feed status for the Orders UI. */
  liveStatus: "offline" | "connecting" | "live" | "polling";
  lastStatusChangeAt: number | null;
  /** Wallet redirect from last successful initiate, if any. */
  lastPaymentRedirectUrl: string | null;

  placeOrder: (input: {
    items: CartItem[];
    address: Address | null;
    paymentMethod: PaymentMethod;
    orderType: OrderType;
    specialInstructions?: string;
    tipAmount?: number;
    voucherCode?: string;
    transferReference?: string;
    proofImageUri?: string | null;
  }) => Promise<CustomerOrder>;
  fetchMyOrders: (opts?: { force?: boolean }) => Promise<void>;
  pollActiveOrder: () => Promise<boolean>;
  /** Merge a live order payload (WebSocket or poll). Returns true if status changed. */
  applyOrderUpdate: (order: CustomerOrder) => boolean;
  setLiveStatus: (status: OrderState["liveStatus"]) => void;
  clearPaymentRedirect: () => void;
  reorderToCart: (order: CustomerOrder) => number;
  rateOrder: (
    orderId: number,
    score: number,
    comment?: string
  ) => Promise<void>;
}

function splitOrders(orders: CustomerOrder[]) {
  const activeOrders = orders.filter((o) => ACTIVE.includes(o.status));
  const past = orders.filter(
    (o) => o.status === "delivered" || o.status === "cancelled"
  );
  return {
    activeOrders,
    activeOrder: activeOrders[0] || null,
    pastOrders: past,
  };
}

function upsertActive(
  list: CustomerOrder[],
  order: CustomerOrder
): CustomerOrder[] {
  const next = [order, ...list.filter((o) => o.id !== order.id)];
  return next.sort(
    (a, b) =>
      new Date(b.placed_at).getTime() - new Date(a.placed_at).getTime()
  );
}

export const useOrderStore = create<OrderState>((set, get) => ({
  activeOrder: null,
  activeOrders: [],
  pastOrders: [],
  isLoading: false,
  isPlacing: false,
  error: null,
  lastFetchedAt: null,
  liveStatus: "offline",
  lastStatusChangeAt: null,
  lastPaymentRedirectUrl: null,

  setLiveStatus: (liveStatus) => set({ liveStatus }),
  clearPaymentRedirect: () => set({ lastPaymentRedirectUrl: null }),

  applyOrderUpdate: (order) => {
    const prev =
      get().activeOrders.find((o) => o.id === order.id) ||
      (get().activeOrder?.id === order.id ? get().activeOrder : null) ||
      get().pastOrders.find((o) => o.id === order.id) ||
      null;
    // WS payloads are sometimes slim — keep prior line items / totals when missing
    const merged: CustomerOrder = {
      ...(prev || order),
      ...order,
      items:
        order.items && order.items.length > 0
          ? order.items
          : prev?.items?.length
            ? prev.items
            : order.items || [],
      total: order.total || prev?.total || 0,
      restaurant_name:
        order.restaurant_name ||
        prev?.restaurant_name ||
        useRestaurantStore.getState().restaurant?.name ||
        "Restaurant",
      payment_method: order.payment_method || prev?.payment_method || "cod",
      payment_status:
        order.payment_status !== undefined
          ? order.payment_status
          : prev?.payment_status ?? null,
    };
    const wasInActive = get().activeOrders.some((o) => o.id === merged.id);
    const statusChanged = Boolean(prev && prev.status !== merged.status);
    const closed =
      merged.status === "delivered" || merged.status === "cancelled";

    if (closed) {
      set((state) => {
        const activeOrders = state.activeOrders.filter(
          (o) => o.id !== merged.id
        );
        return {
          activeOrders,
          activeOrder: activeOrders[0] || null,
          pastOrders: [
            merged,
            ...state.pastOrders.filter((o) => o.id !== merged.id),
          ],
          lastFetchedAt: Date.now(),
          lastStatusChangeAt: statusChanged
            ? Date.now()
            : state.lastStatusChangeAt,
        };
      });
      return statusChanged || wasInActive;
    }

    if (ACTIVE.includes(merged.status)) {
      set((state) => {
        const activeOrders = upsertActive(state.activeOrders, merged);
        return {
          activeOrders,
          activeOrder: activeOrders[0] || null,
          pastOrders: state.pastOrders.filter((o) => o.id !== merged.id),
          lastFetchedAt: Date.now(),
          lastStatusChangeAt: statusChanged
            ? Date.now()
            : state.lastStatusChangeAt,
        };
      });
      return statusChanged || !wasInActive;
    }

    return false;
  },

  placeOrder: async ({
    items,
    address,
    paymentMethod,
    orderType,
    specialInstructions,
    tipAmount,
    voucherCode,
    transferReference,
    proofImageUri,
  }) => {
    const restaurant = useRestaurantStore.getState().restaurant;
    if (!restaurant?.id) {
      throw new Error("Restaurant is unavailable. Pull to refresh and try again.");
    }
    if (restaurant.is_accepting_orders === false) {
      throw new Error("This kitchen is not accepting orders right now.");
    }
    if (!(await getAccessToken())) {
      throw new Error("Sign in to place an order.");
    }
    if (orderType === "delivery" && !address?.id) {
      throw new Error("Add a delivery address before placing an order.");
    }

    set({ isPlacing: true, error: null });
    try {
      const fulfillmentType =
        orderType === "pickup" ? ("pickup" as const) : ("delivery" as const);
      const { order, paymentRedirectUrl } = await createOrder({
        restaurantId: restaurant.id, // createOrder uses baked TENANT id
        deliveryAddressId:
          fulfillmentType === "delivery" ? address!.id : null,
        orderType: fulfillmentType,
        specialInstructions,
        tipAmount: tipAmount || 0,
        voucherCode,
        items,
        paymentMethod,
        transferReference,
        proofImageUri,
      });
      set((state) => {
        const activeOrders = upsertActive(state.activeOrders, order);
        return {
          activeOrders,
          activeOrder: activeOrders[0] || null,
          isPlacing: false,
          lastFetchedAt: Date.now(),
          lastPaymentRedirectUrl: paymentRedirectUrl,
        };
      });
      return order;
    } catch (e) {
      // Order exists on the server — surface it even when payment initiate failed
      if (e instanceof PaymentInitiateError) {
        try {
          const order = await fetchOrderDetail(e.orderId);
          set((state) => {
            const activeOrders = upsertActive(state.activeOrders, order);
            return {
              activeOrders,
              activeOrder: activeOrders[0] || null,
              isPlacing: false,
              lastFetchedAt: Date.now(),
              error: e.message,
            };
          });
        } catch {
          set({ isPlacing: false, error: e.message });
        }
        throw e;
      }
      const message = e instanceof Error ? e.message : "Could not place order";
      set({ isPlacing: false, error: message });
      throw e;
    }
  },

  fetchMyOrders: async (opts) => {
    if (!(await getAccessToken())) {
      set({
        activeOrder: null,
        activeOrders: [],
        pastOrders: [],
        lastFetchedAt: Date.now(),
      });
      return;
    }
    const { lastFetchedAt, isLoading } = get();
    if (
      !opts?.force &&
      lastFetchedAt &&
      Date.now() - lastFetchedAt < 8_000
    ) {
      return;
    }
    if (isLoading) return;

    set({ isLoading: true, error: null });
    try {
      const orders = await fetchOrders();
      const split = splitOrders(orders);
      const hydrated = await Promise.all(
        split.activeOrders.map(async (o) => {
          if (o.items && o.items.length > 0) return o;
          try {
            return await fetchOrderDetail(o.id);
          } catch {
            return o;
          }
        })
      );
      set({
        activeOrders: hydrated,
        activeOrder: hydrated[0] || null,
        pastOrders: split.pastOrders,
        isLoading: false,
        lastFetchedAt: Date.now(),
      });
    } catch (e) {
      try {
        const activeList = await fetchActiveOrders();
        set({
          activeOrders: activeList,
          activeOrder: activeList[0] || null,
          isLoading: false,
          lastFetchedAt: Date.now(),
          error: e instanceof Error ? e.message : "Could not load orders",
        });
      } catch {
        set({
          isLoading: false,
          error: e instanceof Error ? e.message : "Could not load orders",
        });
      }
    }
  },

  pollActiveOrder: async () => {
    const list = get().activeOrders;
    if (!list.length) return false;
    if (!(await getAccessToken())) return false;
    let changed = false;
    for (const current of list) {
      if (!ACTIVE.includes(current.status)) continue;
      try {
        const detail = await fetchOrderDetail(current.id);
        if (get().applyOrderUpdate(detail)) changed = true;
      } catch {
        /* keep going */
      }
    }
    return changed;
  },

  /** Re-add past order lines into cart by menu_item_id or name match. */
  reorderToCart: (order) => {
    const menuItems = useMenuStore.getState().menuItems;
    const addItem = useCartStore.getState().addItem;
    let added = 0;
    for (const line of order.items) {
      const match =
        menuItems.find((m) => m.id === line.menu_item_id) ||
        menuItems.find(
          (m) => m.name.toLowerCase() === line.item_name.toLowerCase()
        );
      if (!match || !match.is_available) continue;
      addItem(match, [], line.quantity);
      added += 1;
    }
    return added;
  },

  rateOrder: async (orderId, score, comment = "") => {
    await apiRateOrder(orderId, score, comment);
    set((state) => ({
      pastOrders: state.pastOrders.map((o) =>
        o.id === orderId
          ? { ...o, rating: { score, comment } }
          : o
      ),
    }));
  },
}));
