/**
 * API client — Django backend (Postgres).
 * Set EXPO_PUBLIC_MENU_API_URL to the backend origin (default localhost:8000).
 */

const API_BASE =
  process.env.EXPO_PUBLIC_MENU_API_URL?.replace(/\/$/, "") ||
  "http://localhost:8000";

export type MenuCatalogResponse = {
  categories: import("@/types").Category[];
  menuItems: import("@/types").MenuItem[];
  updatedAt: string;
};

export type RestaurantStatus = {
  id: number;
  name: string;
  slug: string;
  phone?: string;
  address?: string;
  is_accepting_orders: boolean;
  delivery_fee: number;
  min_order_amount: number;
  estimated_delivery_minutes: number;
};

export async function fetchMenuCatalog(): Promise<MenuCatalogResponse> {
  const res = await fetch(`${API_BASE}/api/menu/categories/catalog/`, {
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`Menu API error (${res.status})`);
  }

  return res.json();
}

/** Live open / paused status from Postgres via Django. */
export async function fetchRestaurantStatus(): Promise<RestaurantStatus | null> {
  const res = await fetch(
    `${API_BASE}/api/restaurant/?_=${Date.now()}`,
    {
      headers: { Accept: "application/json", "Cache-Control": "no-cache" },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    throw new Error(`Restaurant API error (${res.status})`);
  }

  const data = await res.json();
  const list = Array.isArray(data)
    ? data
    : Array.isArray(data?.results)
      ? data.results
      : data
        ? [data]
        : [];

  if (list.length === 0) return null;
  const raw = list[0] as Record<string, unknown>;
  return {
    id: Number(raw.id),
    name: String(raw.name ?? ""),
    slug: String(raw.slug ?? ""),
    phone: raw.phone ? String(raw.phone) : undefined,
    address: raw.address ? String(raw.address) : undefined,
    is_accepting_orders: Boolean(raw.is_accepting_orders),
    delivery_fee: Number(raw.delivery_fee ?? 0),
    min_order_amount: Number(raw.min_order_amount ?? 0),
    estimated_delivery_minutes: Number(raw.estimated_delivery_minutes ?? 25),
  };
}
