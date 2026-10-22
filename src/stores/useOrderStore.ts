import { create } from "zustand";
import {
  CustomerOrder,
  OrderStatus,
  PaymentMethod,
  Address,
  CartItem,
} from "@/types";
import { BRAND } from "@/constants/brand";

interface OrderState {
  activeOrder: CustomerOrder | null;
  pastOrders: CustomerOrder[];
  placeOrder: (
    items: CartItem[],
    subtotal: number,
    deliveryFee: number,
    tax: number,
    total: number,
    address: Address,
    paymentMethod: PaymentMethod
  ) => CustomerOrder;
  advanceOrderStatus: (newStatus: OrderStatus) => void;
}

export const useOrderStore = create<OrderState>((set) => ({
  activeOrder: null,
  pastOrders: [],

  placeOrder: (
    items,
    subtotal,
    deliveryFee,
    tax,
    total,
    address,
    paymentMethod
  ) => {
    const orderNum = `ORD-${Date.now().toString().slice(-6)}`;
    const newOrder: CustomerOrder = {
      id: Date.now(),
      order_number: orderNum,
      restaurant_name: BRAND.name,
      placed_at: new Date().toISOString(),
      estimated_delivery: "30-35 mins",
      status: "pending",
      order_type: "delivery",
      items: items.map((i) => ({
        item_name: i.menu_item.name,
        quantity: i.quantity,
        unit_price: i.menu_item.price,
        total_price: i.item_total,
        modifiers: i.selected_modifiers.map((m) => m.modifier_name),
      })),
      subtotal,
      delivery_fee: deliveryFee,
      tax_amount: tax,
      total,
      delivery_address: address,
      payment_method: paymentMethod,
    };

    set({ activeOrder: newOrder });
    return newOrder;
  },

  advanceOrderStatus: (newStatus) => {
    set((state) => {
      if (!state.activeOrder) return state;
      const updated = { ...state.activeOrder, status: newStatus };

      if (newStatus === "delivered") {
        return {
          activeOrder: null,
          pastOrders: [updated, ...state.pastOrders],
        };
      }

      return { activeOrder: updated };
    });
  },
}));
