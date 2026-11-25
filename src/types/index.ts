export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export type OrderType = "delivery" | "pickup" | "dine_in";

export type StaffAppRole = "kitchen" | "waiter" | "admin" | "owner" | "delivery";

export type PaymentMethod =
  | "cod"
  | "jazzcash"
  | "easypaisa"
  | "jazzcash_transfer"
  | "easypaisa_transfer";

export type PaymentMethodDetails = {
  account_number: string;
  account_title: string;
  label: string;
};

export interface ItemModifier {
  id: number;
  group_name: string;
  name: string;
  price_adjustment: number;
  is_default: boolean;
  sort_order: number;
  is_available?: boolean;
  max_selections?: number;
}

export interface MenuItem {
  id: number;
  category_id: number;
  category_name?: string;
  name: string;
  description: string;
  price: number;
  image_url: string;
  is_available: boolean;
  is_featured: boolean;
  prep_time_minutes: number;
  allergens?: string[];
  tags?: string[];
  modifiers?: ItemModifier[];
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
}

export interface CartItemModifier {
  id: number;
  modifier_name: string;
  price_adjustment: number;
}

export interface CartItem {
  cart_id: string; // unique ID for this cart line
  menu_item: MenuItem;
  quantity: number;
  selected_modifiers: CartItemModifier[];
  item_total: number;
  notes?: string;
  /** Loyalty reward — free in cart; points deducted only when the order is placed. */
  loyalty_reward_id?: number;
  loyalty_points_cost?: number;
}

export interface Address {
  id: number;
  label: "Home" | "Work" | "Other";
  address_line_1: string;
  address_line_2?: string;
  city: string;
  is_default?: boolean;
  latitude?: number | null;
  longitude?: number | null;
}

export interface GuestDeliveryDraft {
  full_name: string;
  phone: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface CustomerProfile {
  id: number;
  name: string;
  email: string;
  phone: string;
  tier: "VIP Gold" | "Platinum" | "Silver" | "Member";
  loyalty_points?: number;
  orders_count?: number;
  lifetime_spend?: number;
  favorites_count?: number;
  /** False for Google-only accounts (no local password). */
  has_usable_password?: boolean;
  /** Set when user has restaurant staff membership / staff_profile */
  staff_role?: StaffAppRole | null;
  membership_role?: string | null;
}

export interface RestaurantTable {
  id: number;
  label: string;
  is_active: boolean;
  sort_order: number;
}

export interface LoyaltySummary {
  loyalty_points: number;
  loyalty_tier: CustomerProfile["tier"];
  orders_count: number;
  lifetime_spend: number;
  favorites_count: number;
  points_per_rupees: number;
}

export interface OrderRating {
  score: number;
  comment?: string;
}

export interface CustomerOrder {
  id: number;
  order_number: string;
  restaurant_name: string;
  placed_at: string;
  estimated_delivery: string;
  status: OrderStatus;
  order_type: OrderType;
  table_label?: string;
  placed_by_name?: string | null;
  items: {
    menu_item_id?: number;
    item_name: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    modifiers?: string[];
  }[];
  subtotal: number;
  delivery_fee: number;
  tax_amount: number;
  tip_amount?: number;
  total: number;
  delivery_address: Address;
  payment_method: PaymentMethod;
  payment_status?: "pending" | "completed" | "failed" | "refunded" | null;
  loyalty_points_awarded?: number;
  rating?: OrderRating | null;
  rider?: {
    name: string;
    phone: string;
  };
}
