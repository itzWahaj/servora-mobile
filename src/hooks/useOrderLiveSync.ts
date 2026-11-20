import { useCallback, useEffect, useRef } from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useFocusEffect } from "expo-router";
import { mapOrder, type ApiOrder } from "@/lib/api";
import { orderSocket } from "@/lib/orderSocket";
import { useAuthStore } from "@/stores/useAuthStore";
import { useOrderStore } from "@/stores/useOrderStore";

const ACTIVE_POLL_MS = 4_000;
const IDLE_POLL_MS = 20_000;

/**
 * WebSocket + polling so Orders tracks status changes live.
 * Mount on the Orders screen.
 */
export function useOrderLiveSync() {
  const customer = useAuthStore((s) => s.customer);
  const fetchMyOrders = useOrderStore((s) => s.fetchMyOrders);
  const pollActiveOrder = useOrderStore((s) => s.pollActiveOrder);
  const applyOrderUpdate = useOrderStore((s) => s.applyOrderUpdate);
  const setLiveStatus = useOrderStore((s) => s.setLiveStatus);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // WebSocket while signed in (screen mounted)
  useEffect(() => {
    if (!customer) {
      orderSocket.disconnect();
      setLiveStatus("offline");
      return;
    }

    orderSocket.connect({
      onStatus: (status) => {
        if (status === "offline" && useOrderStore.getState().activeOrder) {
          setLiveStatus("polling");
        } else {
          setLiveStatus(status);
        }
      },
      onMessage: (data) => {
        if (!data?.order || typeof data.order !== "object") return;
        if (
          data.type !== "order_status_update" &&
          data.type !== "new_order"
        ) {
          return;
        }
        try {
          const mapped = mapOrder(data.order as ApiOrder);
          applyOrderUpdate(mapped);
          setLiveStatus("live");
          // History / multi-order: refresh list when something closes or appears
          if (
            data.type === "new_order" ||
            (data.order as ApiOrder).status === "delivered" ||
            (data.order as ApiOrder).status === "cancelled"
          ) {
            void fetchMyOrders({ force: true });
          }
        } catch {
          /* ignore bad payloads */
        }
      },
    });

    return () => {
      orderSocket.disconnect();
    };
  }, [customer, applyOrderUpdate, setLiveStatus, fetchMyOrders]);

  // Focused polling fallback + adaptive interval
  useFocusEffect(
    useCallback(() => {
      if (!customer) return;

      void fetchMyOrders({ force: true });

      const clear = () => {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
      };

      const tick = () => {
        const active = useOrderStore.getState().activeOrder;
        if (active) {
          void pollActiveOrder().then((changed) => {
            if (changed && useOrderStore.getState().liveStatus !== "live") {
              setLiveStatus("polling");
            }
          });
        } else {
          void fetchMyOrders();
        }
      };

      const arm = () => {
        clear();
        const hasActive = Boolean(useOrderStore.getState().activeOrder);
        timerRef.current = setInterval(
          tick,
          hasActive ? ACTIVE_POLL_MS : IDLE_POLL_MS
        );
      };

      arm();
      // Immediate poll when an active order is present
      if (useOrderStore.getState().activeOrder) {
        void pollActiveOrder();
      }

      const unsub = useOrderStore.subscribe((state, prev) => {
        if (Boolean(state.activeOrder?.id) !== Boolean(prev.activeOrder?.id)) {
          arm();
        }
      });

      return () => {
        clear();
        unsub();
      };
    }, [customer, fetchMyOrders, pollActiveOrder, setLiveStatus])
  );

  // Resume from background → force sync
  useEffect(() => {
    if (!customer) return;
    const onChange = (next: AppStateStatus) => {
      if (next === "active") {
        void fetchMyOrders({ force: true });
        void pollActiveOrder();
      }
    };
    const sub = AppState.addEventListener("change", onChange);
    return () => sub.remove();
  }, [customer, fetchMyOrders, pollActiveOrder]);
}
