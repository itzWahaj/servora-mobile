import { create } from "zustand";
import { Category, MenuItem } from "@/types";
import { fetchMenuCatalog } from "@/lib/api";
import { persistGetJson, persistSetJson } from "@/lib/persist";

const MENU_CACHE_KEY = "fl_menu_catalog_v1";
const MEMORY_TTL_MS = 30_000;

type MenuCachePayload = {
  categories: Category[];
  menuItems: MenuItem[];
  updatedAt: string | null;
};

interface MenuState {
  categories: Category[];
  menuItems: MenuItem[];
  updatedAt: string | null;
  isLoading: boolean;
  error: string | null;
  lastFetchedAt: number | null;
  hydrated: boolean;
  /** Set from Home so Menu can select that category on arrival */
  pendingCategoryId: number | null;
  setPendingCategoryId: (id: number | null) => void;
  hydrate: () => Promise<void>;
  fetchMenu: (opts?: { force?: boolean }) => Promise<void>;
}

function persistCatalog(payload: MenuCachePayload) {
  void persistSetJson(MENU_CACHE_KEY, payload);
}

export const useMenuStore = create<MenuState>((set, get) => ({
  categories: [],
  menuItems: [],
  updatedAt: null,
  isLoading: false,
  error: null,
  lastFetchedAt: null,
  hydrated: false,
  pendingCategoryId: null,
  setPendingCategoryId: (id) => set({ pendingCategoryId: id }),

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const cached = await persistGetJson<MenuCachePayload>(MENU_CACHE_KEY);
      if (
        cached &&
        Array.isArray(cached.menuItems) &&
        cached.menuItems.length > 0
      ) {
        set({
          categories: Array.isArray(cached.categories)
            ? cached.categories
            : [],
          menuItems: cached.menuItems,
          updatedAt: cached.updatedAt ?? null,
          hydrated: true,
        });
        return;
      }
    } catch {
      /* ignore bad cache */
    }
    set({ hydrated: true });
  },

  fetchMenu: async (opts) => {
    const { lastFetchedAt, isLoading, menuItems } = get();
    // Avoid hammering the API on rapid tab switches (30s memory cache)
    if (
      !opts?.force &&
      lastFetchedAt &&
      Date.now() - lastFetchedAt < MEMORY_TTL_MS &&
      menuItems.length > 0
    ) {
      return;
    }
    if (isLoading) return;

    const hasCache = menuItems.length > 0;
    // Keep cached UI visible — only skeleton when we have nothing to show.
    set({
      isLoading: !hasCache,
      error: null,
    });
    try {
      const catalog = await fetchMenuCatalog();
      const categories = Array.isArray(catalog?.categories)
        ? catalog.categories.filter((c) => c.is_active !== false)
        : [];
      const nextItems = Array.isArray(catalog?.menuItems)
        ? catalog.menuItems.filter((i) => i.is_available !== false)
        : [];

      if (categories.length === 0 && nextItems.length === 0) {
        throw new Error("Menu catalog returned empty or invalid data");
      }

      const updatedAt = catalog.updatedAt ?? null;
      set({
        categories,
        menuItems: nextItems,
        updatedAt,
        isLoading: false,
        error: null,
        lastFetchedAt: Date.now(),
      });
      persistCatalog({ categories, menuItems: nextItems, updatedAt });
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not load menu";
      const throttled = /throttl/i.test(message);
      set({
        isLoading: false,
        // Keep showing cache if we have it; only surface error when empty.
        error:
          get().menuItems.length > 0
            ? null
            : throttled
              ? message
              : `${message}. Check EXPO_PUBLIC_MENU_API_URL / backend.`,
      });
    }
  },
}));
