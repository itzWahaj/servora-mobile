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

  placeOrder: (input: {
    items: CartItem[];
    address: Address | null;
    paymentMethod: PaymentMethod;
    orderType: OrderType;
    specialInstructions?: string;
    tipAmount?: number;
  }) => Promise<CustomerOrder>;
  fetchMyOrders: (opts?: { force?: boolean }) => Promise<void>;
  pollActiveOrder: () => Promise<void>;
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

  placeOrder: async ({
    items,
    address,
    paymentMethod,
    orderType,
    specialInstructions,
    tipAmount,
  }) => {
    const restaurant = useRestaurantStore.getState().restaurant;
    if (!restaurant?.id) {
      throw new Error("Restaurant is unavailable. Pull to refresh and try again.");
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
        restaurantId: restaurant.id,
        deliveryAddressId: orderType === "delivery" ? address!.id : null,
        orderType,
        specialInstructions,
        tipAmount: tipAmount || 0,
        items,
        paymentMethod,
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
    if (!current || !ACTIVE.includes(current.status)) return;
    if (!(await getAccessToken())) return;
    try {
      const detail = await fetchOrderDetail(current.id);
      if (detail.status === "delivered" || detail.status === "cancelled") {
        set((state) => ({
          activeOrder: null,
          pastOrders: [
            detail,
            ...state.pastOrders.filter((o) => o.id !== detail.id),
          ],
        }));
      } else {
        set({ activeOrder: detail });
      }
    } catch {
      /* keep current */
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
