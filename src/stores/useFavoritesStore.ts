import { create } from "zustand";
import {
  fetchFavoriteIds,
  getAccessToken,
  toggleFavorite as apiToggleFavorite,
} from "@/lib/api";
import { persistGetJson, persistSetJson } from "@/lib/persist";

const KEY = "fl_favorites_v1";

interface FavoritesState {
  ids: number[];
  hydrated: boolean;
  syncing: boolean;
  hydrate: () => Promise<void>;
  /** Pull from backend when signed in; falls back to local cache. */
  syncFromServer: () => Promise<void>;
  toggle: (itemId: number) => Promise<void>;
  isFavorite: (itemId: number) => boolean;
  clear: () => void;
}

async function saveLocal(ids: number[]) {
  await persistSetJson(KEY, ids);
}

export const useFavoritesStore = create<FavoritesState>((set, get) => ({
  ids: [],
  hydrated: false,
  syncing: false,

  hydrate: async () => {
    const stored = await persistGetJson<number[]>(KEY);
    set({
      ids: Array.isArray(stored) ? stored : [],
      hydrated: true,
    });
    // If logged in, prefer server list
    if (await getAccessToken()) {
      await get().syncFromServer();
    }
  },

  syncFromServer: async () => {
    if (!(await getAccessToken())) return;
    set({ syncing: true });
    try {
      const ids = await fetchFavoriteIds();
      set({ ids, syncing: false });
      await saveLocal(ids);
    } catch {
      set({ syncing: false });
    }
  },

  toggle: async (itemId) => {
    const was = get().ids.includes(itemId);
    // Optimistic local update
    const optimistic = was
      ? get().ids.filter((id) => id !== itemId)
      : [itemId, ...get().ids];
    set({ ids: optimistic });
    await saveLocal(optimistic);

    if (!(await getAccessToken())) return;

    try {
      const res = await apiToggleFavorite(itemId);
      const ids = res.favorited
        ? Array.from(new Set([itemId, ...get().ids]))
        : get().ids.filter((id) => id !== itemId);
      set({ ids });
      await saveLocal(ids);
    } catch {
      // Revert on failure
      const reverted = was
        ? Array.from(new Set([itemId, ...get().ids]))
        : get().ids.filter((id) => id !== itemId);
      set({ ids: reverted });
      await saveLocal(reverted);
    }
  },

  isFavorite: (itemId) => get().ids.includes(itemId),

  clear: () => {
    set({ ids: [] });
    void saveLocal([]);
  },
}));
