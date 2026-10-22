import { create } from "zustand";
import { CustomerProfile, Address } from "@/types";

interface AuthState {
  customer: CustomerProfile | null;
  addresses: Address[];
  selectedAddress: Address | null;
  setCustomer: (customer: CustomerProfile | null) => void;
  setSelectedAddress: (address: Address) => void;
  addAddress: (address: Omit<Address, "id">) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  customer: null,
  addresses: [],
  selectedAddress: null,

  setCustomer: (customer) => set({ customer }),

  setSelectedAddress: (address) => set({ selectedAddress: address }),

  addAddress: (newAddr) => {
    const created: Address = {
      ...newAddr,
      id: Date.now(),
    };
    set((state) => ({
      addresses: [...state.addresses, created],
      selectedAddress: created,
    }));
  },
}));
