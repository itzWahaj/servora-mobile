import { create } from "zustand";
import type { Address, CartItem, OrderType, PaymentMethod } from "@/types";
import { persistGetJson, persistRemove, persistSetJson } from "@/lib/persist";

const KEY = "fl_offline_order_queue_v1";

export type QueuedOrderPayload = {
  id: string;
  createdAt: number;
  items: CartItem[];
  address: Address | null;
  paymentMethod: PaymentMethod;
  orderType: OrderType;
  specialInstructions?: string;
  tipAmount?: number;
  voucherCode?: string;
  transferReference?: string;
  /** Proof image URIs may be stale after long offline — kept best-effort. */
  proofImageUri?: string | null;
};

type OfflineOrderQueueState = {
  queue: QueuedOrderPayload[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  enqueue: (payload: Omit<QueuedOrderPayload, "id" | "createdAt">) => Promise<string>;
  dequeue: (id: string) => Promise<void>;
  clear: () => Promise<void>;
};

function persist(queue: QueuedOrderPayload[]) {
  void persistSetJson(KEY, queue);
}

export const useOfflineOrderQueue = create<OfflineOrderQueueState>((set, get) => ({
  queue: [],
  hydrated: false,

  hydrate: async () => {
    const stored = await persistGetJson<QueuedOrderPayload[]>(KEY);
    set({
      queue: Array.isArray(stored) ? stored : [],
      hydrated: true,
    });
  },

  enqueue: async (payload) => {
    const id = `q-${Date.now()}`;
    const row: QueuedOrderPayload = {
      ...payload,
      id,
      createdAt: Date.now(),
    };
    const queue = [...get().queue, row];
    set({ queue });
    persist(queue);
    return id;
  },

  dequeue: async (id) => {
    const queue = get().queue.filter((q) => q.id !== id);
    set({ queue });
    if (queue.length === 0) await persistRemove(KEY);
    else persist(queue);
  },

  clear: async () => {
    set({ queue: [] });
    await persistRemove(KEY);
  },
}));
