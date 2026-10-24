import { create } from "zustand";
import { Category, MenuItem } from "@/types";
import { fetchMenuCatalog } from "@/lib/api";

interface MenuState {
  categories: Category[];
  menuItems: MenuItem[];
  updatedAt: string | null;
  isLoading: boolean;
  error: string | null;
  lastFetchedAt: number | null;
  /** Set from Home so Menu can select that category on arrival */
  pendingCategoryId: number | null;
  setPendingCategoryId: (id: number | null) => void;
  fetchMenu: (opts?: { force?: boolean }) => Promise<void>;
}

export const useMenuStore = create<MenuState>((set, get) => ({
  categories: [],
  menuItems: [],
  updatedAt: null,
  isLoading: false,
  error: null,
  lastFetchedAt: null,
  pendingCategoryId: null,
  setPendingCategoryId: (id) => set({ pendingCategoryId: id }),

  fetchMenu: async (opts) => {
    const { lastFetchedAt, isLoading } = get();
    // Avoid hammering the API on rapid tab switches (30s cache)
    if (
      !opts?.force &&
      lastFetchedAt &&
      Date.now() - lastFetchedAt < 30_000 &&
      get().menuItems.length > 0
    ) {
      return;
    }
    if (isLoading) return;

    set({ isLoading: true, error: null });
    try {
      const catalog = await fetchMenuCatalog();
      const categories = Array.isArray(catalog?.categories)
        ? catalog.categories
        : [];
      const menuItems = Array.isArray(catalog?.menuItems)
        ? catalog.menuItems
        : [];

      if (categories.length === 0 && menuItems.length === 0) {
        throw new Error("Menu catalog returned empty or invalid data");
      }

      set({
        categories: categories.filter((c) => c.is_active !== false),
        menuItems: menuItems.filter((i) => i.is_available !== false),
        updatedAt: catalog.updatedAt ?? null,
        isLoading: false,
        error: null,
        lastFetchedAt: Date.now(),
      });
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not load menu";
      const throttled = /throttl/i.test(message);
      set({
        isLoading: false,
        error: throttled
          ? message
          : `${message}. Check EXPO_PUBLIC_MENU_API_URL / backend.`,
      });
    }
  },
}));
