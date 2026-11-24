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
  activeOrder: CustomerOrder | null;
  pastOrders: CustomerOrder[];
  isLoading: boolean;
  isPlacing: boolean;
  error: string | null;
  lastFetchedAt: number | null;
  /** WebSocket / polling feed status for the Orders UI. */
  liveStatus: "offline" | "connecting" | "live" | "polling";
  lastStatusChangeAt: number | null;

  placeOrder: (input: {
    items: CartItem[];
    address: Address | null;
    paymentMethod: PaymentMethod;
    orderType: OrderType;
    specialInstructions?: string;
    tipAmount?: number;
    transferReference?: string;
    proofImageUri?: string | null;
  }) => Promise<CustomerOrder>;
  fetchMyOrders: (opts?: { force?: boolean }) => Promise<void>;
  pollActiveOrder: () => Promise<boolean>;
  /** Merge a live order payload (WebSocket or poll). Returns true if status changed. */
  applyOrderUpdate: (order: CustomerOrder) => boolean;
  setLiveStatus: (status: OrderState["liveStatus"]) => void;
  reorderToCart: (order: CustomerOrder) => number;
  rateOrder: (
    orderId: number,
    score: number,
    comment?: string
  ) => Promise<void>;
}

function splitOrders(orders: CustomerOrder[]) {
  const active = orders.find((o) => ACTIVE.includes(o.status)) || null;
  const past = orders.filter(
    (o) => o.status === "delivered" || o.status === "cancelled"
  );
  return { activeOrder: active, pastOrders: past };
}

export const useOrderStore = create<OrderState>((set, get) => ({
  activeOrder: null,
  pastOrders: [],
  isLoading: false,
  isPlacing: false,
  error: null,
  lastFetchedAt: null,
  liveStatus: "offline",
  lastStatusChangeAt: null,

  setLiveStatus: (liveStatus) => set({ liveStatus }),

  applyOrderUpdate: (order) => {
    const prev =
      get().activeOrder?.id === order.id
        ? get().activeOrder
        : get().pastOrders.find((o) => o.id === order.id) || null;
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
    };
    const wasActive = get().activeOrder?.id === merged.id ? get().activeOrder : null;
    const statusChanged = Boolean(
      prev && prev.status !== merged.status
    );
    const closed =
      merged.status === "delivered" || merged.status === "cancelled";

    if (closed) {
      set((state) => ({
        activeOrder:
          state.activeOrder?.id === merged.id ? null : state.activeOrder,
        pastOrders: [
          merged,
          ...state.pastOrders.filter((o) => o.id !== merged.id),
        ],
        lastFetchedAt: Date.now(),
        lastStatusChangeAt: statusChanged
          ? Date.now()
          : state.lastStatusChangeAt,
      }));
      return statusChanged || Boolean(wasActive);
    }

    if (ACTIVE.includes(merged.status)) {
      set((state) => ({
        activeOrder:
          !state.activeOrder || state.activeOrder.id === merged.id
            ? merged
            : state.activeOrder,
        pastOrders: state.pastOrders.filter((o) => o.id !== merged.id),
        lastFetchedAt: Date.now(),
        lastStatusChangeAt: statusChanged
          ? Date.now()
          : state.lastStatusChangeAt,
      }));
      return statusChanged || !wasActive;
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
      const order = await createOrder({
        restaurantId: restaurant.id, // createOrder uses baked TENANT id
        deliveryAddressId: orderType === "delivery" ? address!.id : null,
        orderType,
        specialInstructions,
        tipAmount: tipAmount || 0,
        items,
        paymentMethod,
        transferReference,
        proofImageUri,
      });
      set({
        activeOrder: order,
        isPlacing: false,
        lastFetchedAt: Date.now(),
      });
      return order;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not place order";
      set({ isPlacing: false, error: message });
      throw e;
    }
  },

  fetchMyOrders: async (opts) => {
    if (!(await getAccessToken())) {
      set({ activeOrder: null, pastOrders: [], lastFetchedAt: Date.now() });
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
      const { activeOrder, pastOrders } = splitOrders(orders);
      let active = activeOrder;
      if (active && (!active.items || active.items.length === 0)) {
        try {
          active = await fetchOrderDetail(active.id);
        } catch {
          /* keep slim */
        }
      }
      set({
        activeOrder: active,
        pastOrders,
        isLoading: false,
        lastFetchedAt: Date.now(),
      });
    } catch (e) {
      try {
        const activeList = await fetchActiveOrders();
        set({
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
    const current = get().activeOrder;
    if (!current || !ACTIVE.includes(current.status)) return false;
    if (!(await getAccessToken())) return false;
    try {
      const detail = await fetchOrderDetail(current.id);
      return get().applyOrderUpdate(detail);
    } catch {
      return false;
    }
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
