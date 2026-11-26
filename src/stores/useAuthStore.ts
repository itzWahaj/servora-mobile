import { create } from "zustand";
import { Address, CustomerProfile } from "@/types";
import {
  clearTokens,
  createAddress,
  fetchAddresses,
  fetchMe,
  getAccessToken,
  guestCheckout,
  login as apiLogin,
  loginWithGoogle as apiLoginWithGoogle,
  logout as apiLogout,
  register as apiRegister,
  setDefaultAddress,
  setSessionInvalidatedHandler,
  confirmPhoneChange,
} from "@/lib/api";
import { useFavoritesStore } from "@/stores/useFavoritesStore";
import { usePrefsStore } from "@/stores/usePrefsStore";
import type { GuestDeliveryDraft } from "@/types";

interface AuthState {
  customer: CustomerProfile | null;
  addresses: Address[];
  selectedAddress: Address | null;
  authReady: boolean;
  isAuthLoading: boolean;
  authError: string | null;

  hydrate: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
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
    latitude?: number | null;
    longitude?: number | null;
  }) => Promise<Address>;
  /** Save phone after email OTP verification. */
  updatePhone: (phone: string, otp: string) => Promise<void>;
  /** Create/reuse guest customer + address, then hydrate session */
  ensureGuestCheckout: (draft: GuestDeliveryDraft) => Promise<Address>;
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
    // Keep UI in sync when API refresh fails mid-session
    setSessionInvalidatedHandler(() => {
      useFavoritesStore.getState().clear();
      usePrefsStore.getState().resetFulfillmentSetup();
      set({
        customer: null,
        addresses: [],
        selectedAddress: null,
        authError: null,
      });
    });
    const token = await getAccessToken();
    if (!token) {
      usePrefsStore.getState().resetFulfillmentSetup();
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
      let addresses: Awaited<ReturnType<typeof fetchAddresses>> = [];
      if (!customer.staff_role) {
        try {
          addresses = await fetchAddresses();
        } catch {
          addresses = [];
        }
      }
      set({
        customer,
        addresses,
        selectedAddress: pickSelected(addresses, get().selectedAddress),
        authReady: true,
        authError: null,
      });
      if (!customer.staff_role) {
        void useFavoritesStore.getState().syncFromServer();
      }
    } catch {
      await clearTokens();
      usePrefsStore.getState().resetFulfillmentSetup();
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
      let addresses: Awaited<ReturnType<typeof fetchAddresses>> = [];
      if (!customer.staff_role) {
        try {
          addresses = await fetchAddresses();
        } catch {
          addresses = [];
        }
      }
      set({
        customer,
        addresses,
        selectedAddress: pickSelected(addresses, null),
        isAuthLoading: false,
        authReady: true,
        authError: null,
      });
      if (!customer.staff_role) {
        void useFavoritesStore.getState().syncFromServer();
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Login failed";
      set({ isAuthLoading: false, authError: message });
      throw e;
    }
  },

  loginWithGoogle: async (idToken) => {
    set({ isAuthLoading: true, authError: null });
    try {
      await apiLoginWithGoogle(idToken);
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
      const message =
        e instanceof Error ? e.message : "Google sign-in failed";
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
    usePrefsStore.getState().resetFulfillmentSetup();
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

  updatePhone: async (phone, otp) => {
    const customer = await confirmPhoneChange({ phone, otp });
    set({ customer });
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

  ensureGuestCheckout: async (draft) => {
    set({ isAuthLoading: true, authError: null });
    try {
      const { address } = await guestCheckout({
        full_name: draft.full_name,
        phone: draft.phone,
        address_line_1: draft.address_line_1,
        address_line_2: draft.address_line_2,
        city: draft.city || "City",
        latitude: draft.latitude,
        longitude: draft.longitude,
        label: "Other",
      });
      const customer = await fetchMe();
      const addresses = await fetchAddresses();
      set({
        customer,
        addresses,
        selectedAddress: pickSelected(addresses, address),
        isAuthLoading: false,
        authReady: true,
        authError: null,
      });
      return get().selectedAddress || address;
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "Could not continue as guest";
      set({ isAuthLoading: false, authError: message });
      throw e;
    }
  },
}));
