import { create } from "zustand";
import { MenuItem, CartItem, CartItemModifier } from "@/types";

interface CartState {
  items: CartItem[];
  addItem: (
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
  getDeliveryFee: () => number;
  getTax: () => number;
  getTotal: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],

  addItem: (menuItem, selectedModifiers, quantity, notes) => {
    const modTotal = selectedModifiers.reduce(
      (acc, m) => acc + m.price_adjustment,
      0
    );
    const unitTotal = menuItem.price + modTotal;
    const itemTotal = unitTotal * quantity;

    const cartId = `${menuItem.id}-${Date.now()}`;

    set((state) => ({
      items: [
        ...state.items,
        {
          cart_id: cartId,
          menu_item: menuItem,
          quantity,
          selected_modifiers: selectedModifiers,
          item_total: itemTotal,
          notes,
        },
      ],
    }));
  },

  removeItem: (cartId) => {
    set((state) => ({
      items: state.items.filter((item) => item.cart_id !== cartId),
    }));
  },

  updateQuantity: (cartId, quantity) => {
    if (quantity <= 0) {
      get().removeItem(cartId);
      return;
    }

    set((state) => ({
      items: state.items.map((item) => {
        if (item.cart_id === cartId) {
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
        }
        return item;
      }),
    }));
  },

  clearCart: () => set({ items: [] }),

  getItemCount: () => {
    return get().items.reduce((acc, item) => acc + item.quantity, 0);
  },

  getSubtotal: () => {
    return get().items.reduce((acc, item) => acc + item.item_total, 0);
  },

  getDeliveryFee: () => {
    return get().items.length > 0 ? 150 : 0;
  },

  getTax: () => {
    const subtotal = get().getSubtotal();
    return Math.round(subtotal * 0.16); // 16% Punjab sales tax
  },

  getTotal: () => {
    return get().getSubtotal() + get().getDeliveryFee() + get().getTax();
  },
}));
