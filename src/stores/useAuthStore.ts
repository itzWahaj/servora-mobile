import { create } from "zustand";
import { Address, CustomerProfile } from "@/types";
import {
  clearTokens,
  createAddress,
  fetchAddresses,
  fetchMe,
  getAccessToken,
  login as apiLogin,
  logout as apiLogout,
  register as apiRegister,
  setDefaultAddress,
} from "@/lib/api";
import { useFavoritesStore } from "@/stores/useFavoritesStore";

interface AuthState {
  customer: CustomerProfile | null;
  addresses: Address[];
  selectedAddress: Address | null;
  authReady: boolean;
  isAuthLoading: boolean;
  authError: string | null;

  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshAddresses: () => Promise<void>;
  setSelectedAddress: (address: Address) => void;
  addAddress: (input: {
    label: Address["label"];
    address_line_1: string;
    address_line_2?: string;
    city: string;
  }) => Promise<Address>;
}

function pickSelected(addresses: Address[], current: Address | null): Address | null {
  if (current && addresses.some((a) => a.id === current.id)) return current;
  return addresses.find((a) => a.is_default) || addresses[0] || null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  customer: null,
  addresses: [],
  selectedAddress: null,
  authReady: false,
  isAuthLoading: false,
  authError: null,

  hydrate: async () => {
    const token = await getAccessToken();
    if (!token) {
      set({
        customer: null,
        addresses: [],
        selectedAddress: null,
        authReady: true,
        authError: null,
      });
      return;
    }
    try {
      const customer = await fetchMe();
      const addresses = await fetchAddresses();
      set({
        customer,
        addresses,
        selectedAddress: pickSelected(addresses, get().selectedAddress),
        authReady: true,
        authError: null,
      });
      void useFavoritesStore.getState().syncFromServer();
    } catch {
      await clearTokens();
      set({
        customer: null,
        addresses: [],
        selectedAddress: null,
        authReady: true,
        authError: null,
      });
    }
  },

  login: async (email, password) => {
    set({ isAuthLoading: true, authError: null });
    try {
      await apiLogin(email.trim(), password);
      const customer = await fetchMe();
      const addresses = await fetchAddresses();
      set({
        customer,
        addresses,
        selectedAddress: pickSelected(addresses, null),
        isAuthLoading: false,
        authReady: true,
        authError: null,
      });
      void useFavoritesStore.getState().syncFromServer();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Login failed";
      set({ isAuthLoading: false, authError: message });
      throw e;
    }
  },

  register: async (input) => {
    set({ isAuthLoading: true, authError: null });
    try {
      await apiRegister(input);
      await apiLogin(input.email.trim(), input.password);
      const customer = await fetchMe();
      const addresses = await fetchAddresses();
      set({
        customer,
        addresses,
        selectedAddress: pickSelected(addresses, null),
        isAuthLoading: false,
        authReady: true,
        authError: null,
      });
      void useFavoritesStore.getState().syncFromServer();
    } catch (e) {
      const message = e instanceof Error ? e.message : "Registration failed";
      set({ isAuthLoading: false, authError: message });
      throw e;
    }
  },

  logout: async () => {
    await apiLogout();
    useFavoritesStore.getState().clear();
    set({
      customer: null,
      addresses: [],
      selectedAddress: null,
      authError: null,
    });
  },

  refreshAddresses: async () => {
    if (!(await getAccessToken())) return;
    const addresses = await fetchAddresses();
    set({
      addresses,
      selectedAddress: pickSelected(addresses, get().selectedAddress),
    });
  },

  setSelectedAddress: (address) => {
    set({ selectedAddress: address });
    void setDefaultAddress(address.id).catch(() => {
      /* best-effort sync */
    });
  },

  addAddress: async (input) => {
    const created = await createAddress({ ...input, is_default: true });
    const addresses = [...get().addresses.filter((a) => a.id !== created.id), created];
    set({
      addresses,
      selectedAddress: created,
    });
    return created;
  },
}));
