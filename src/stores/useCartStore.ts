import { create } from "zustand";
import { MenuItem, CartItem, CartItemModifier, OrderType } from "@/types";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { usePrefsStore } from "@/stores/usePrefsStore";
import { persistGetJson, persistSetJson, persistRemove } from "@/lib/persist";

const CART_KEY = "fl_cart_v1";

interface CartState {
  items: CartItem[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  addItem: (
    menuItem: MenuItem,
    selectedModifiers: CartItemModifier[],
    quantity: number,
    notes?: string
  ) => void;
  /** Free reward line — points are deducted only when the order is placed. */
  addRewardItem: (input: {
    menuItem: MenuItem;
    rewardId: number;
    pointsCost: number;
    title?: string;
  }) => void;
  updateItem: (
    cartId: string,
    menuItem: MenuItem,
    selectedModifiers: CartItemModifier[],
    quantity: number,
    notes?: string
  ) => void;
  removeItem: (cartId: string) => void;
  updateQuantity: (cartId: string, quantity: number) => void;
  clearCart: () => void;

  getItemCount: () => number;
  getSubtotal: () => number;
  getRewardPointsReserved: () => number;
  getDeliveryFee: () => number;
  getTax: () => number;
  getTaxRate: () => number;
  getMinOrderAmount: () => number;
  getTip: () => number;
  getTotal: () => number;
  getPayableTotal: () => number;
  meetsMinOrder: () => boolean;
  getOrderType: () => OrderType;
}

function persistItems(items: CartItem[]) {
  void persistSetJson(CART_KEY, items);
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  hydrated: false,

  hydrate: async () => {
    const stored = await persistGetJson<CartItem[]>(CART_KEY);
    set({
      items: Array.isArray(stored) ? stored : [],
      hydrated: true,
    });
  },

  addItem: (menuItem, selectedModifiers, quantity, notes) => {
    const modTotal = selectedModifiers.reduce(
      (acc, m) => acc + m.price_adjustment,
      0
    );
    const unitTotal = menuItem.price + modTotal;
    const itemTotal = unitTotal * quantity;
    const cartId = `${menuItem.id}-${Date.now()}`;

    set((state) => {
      const items = [
        ...state.items,
        {
          cart_id: cartId,
          menu_item: menuItem,
          quantity,
          selected_modifiers: selectedModifiers,
          item_total: itemTotal,
          notes,
        },
      ];
      persistItems(items);
      return { items };
    });
  },

  addRewardItem: ({ menuItem, rewardId, pointsCost, title }) => {
    const cartId = `reward-${rewardId}-${Date.now()}`;
    const freeItem: MenuItem = {
      ...menuItem,
      price: 0,
      modifiers: [],
    };
    set((state) => {
      const items = [
        ...state.items,
        {
          cart_id: cartId,
          menu_item: freeItem,
          quantity: 1,
          selected_modifiers: [],
          item_total: 0,
          notes: title ? `Reward: ${title}` : "Loyalty reward",
          loyalty_reward_id: rewardId,
          loyalty_points_cost: pointsCost,
        },
      ];
      persistItems(items);
      return { items };
    });
  },

  updateItem: (cartId, menuItem, selectedModifiers, quantity, notes) => {
    if (quantity <= 0) {
      get().removeItem(cartId);
      return;
    }
    const existing = get().items.find((i) => i.cart_id === cartId);
    // Reward lines stay free and qty 1 — edit only notes.
    if (existing?.loyalty_reward_id) {
      set((state) => {
        const items = state.items.map((item) => {
          if (item.cart_id !== cartId) return item;
          return {
            ...item,
            notes,
            quantity: 1,
            selected_modifiers: [],
            item_total: 0,
            menu_item: { ...item.menu_item, price: 0 },
          };
        });
        persistItems(items);
        return { items };
      });
      return;
    }
    const modTotal = selectedModifiers.reduce(
      (acc, m) => acc + m.price_adjustment,
      0
    );
    const unitTotal = menuItem.price + modTotal;
    set((state) => {
      const items = state.items.map((item) => {
        if (item.cart_id !== cartId) return item;
        return {
          ...item,
          menu_item: menuItem,
          quantity,
          selected_modifiers: selectedModifiers,
          item_total: unitTotal * quantity,
          notes,
        };
      });
      persistItems(items);
      return { items };
    });
  },

  removeItem: (cartId) => {
    set((state) => {
      const items = state.items.filter((item) => item.cart_id !== cartId);
      persistItems(items);
      return { items };
    });
  },

  updateQuantity: (cartId, quantity) => {
    if (quantity <= 0) {
      get().removeItem(cartId);
      return;
    }

    const existing = get().items.find((i) => i.cart_id === cartId);
    // One free treat per reward add — don't let qty inflate points/cost.
    if (existing?.loyalty_reward_id) {
      return;
    }

    set((state) => {
      const items = state.items.map((item) => {
        if (item.cart_id !== cartId) return item;
        const modTotal = item.selected_modifiers.reduce(
          (acc, m) => acc + m.price_adjustment,
          0
        );
        const unitTotal = item.menu_item.price + modTotal;
        return {
          ...item,
          quantity,
          item_total: unitTotal * quantity,
        };
      });
      persistItems(items);
      return { items };
    });
  },

  clearCart: () => {
    set({ items: [] });
    void persistRemove(CART_KEY);
    usePrefsStore.getState().setKitchenNotes("");
    usePrefsStore.getState().setRiderTip(0);
  },

  getItemCount: () =>
    get().items.reduce((acc, item) => acc + item.quantity, 0),

  getSubtotal: () =>
    get().items.reduce((acc, item) => acc + item.item_total, 0),

  getRewardPointsReserved: () =>
    get().items.reduce(
      (acc, item) =>
        acc +
        (item.loyalty_reward_id
          ? Number(item.loyalty_points_cost || 0) * item.quantity
          : 0),
      0
    ),

  getOrderType: () => usePrefsStore.getState().orderType,

  getDeliveryFee: () => {
    if (get().items.length === 0) return 0;
    if (get().getOrderType() === "pickup") return 0;
    const fee = useRestaurantStore.getState().restaurant?.delivery_fee;
    return typeof fee === "number" ? fee : 0;
  },

  getTaxRate: () => {
    const rate = useRestaurantStore.getState().restaurant?.tax_rate;
    return typeof rate === "number" && rate > 0 ? rate : 0.16;
  },

  getTax: () => Math.round(get().getSubtotal() * get().getTaxRate()),

  getMinOrderAmount: () => {
    if (get().getOrderType() === "pickup") return 0;
    const min = useRestaurantStore.getState().restaurant?.min_order_amount;
    return typeof min === "number" ? min : 0;
  },

  getTip: () => {
    if (get().getOrderType() === "pickup") return 0;
    return usePrefsStore.getState().riderTip || 0;
  },

  getTotal: () =>
    get().getSubtotal() + get().getDeliveryFee() + get().getTax(),

  /** Food total + optional cash tip shown separately to rider */
  getPayableTotal: () => get().getTotal() + get().getTip(),

  meetsMinOrder: () => {
    const min = get().getMinOrderAmount();
    if (min <= 0) return true;
    return get().getSubtotal() >= min;
  },
}));
