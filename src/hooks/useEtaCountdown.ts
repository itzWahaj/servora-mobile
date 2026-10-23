import { useEffect, useState } from "react";
import type { CustomerOrder } from "@/types";
import { useRestaurantStore } from "@/stores/useRestaurantStore";

/** Live countdown based on order placed_at + restaurant ETA minutes. */
export function useEtaCountdown(order: CustomerOrder | null) {
  const etaMins =
    useRestaurantStore((s) => s.restaurant?.estimated_delivery_minutes) ?? 30;
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  useEffect(() => {
    if (!order) {
      setRemainingSec(null);
      return;
    }
    const placed = Date.parse(order.placed_at);
    if (!Number.isFinite(placed)) {
      setRemainingSec(null);
      return;
    }
    const target = placed + etaMins * 60_000;

    const tick = () => {
      const left = Math.max(0, Math.round((target - Date.now()) / 1000));
      setRemainingSec(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [order?.id, order?.placed_at, order?.status, etaMins]);

  if (remainingSec == null) {
    return { label: order?.estimated_delivery || "—", done: false };
  }
  if (remainingSec <= 0) {
    return { label: "Arriving soon", done: true };
  }
  const m = Math.floor(remainingSec / 60);
  const s = remainingSec % 60;
  return {
    label: `${m}:${s.toString().padStart(2, "0")}`,
    done: false,
  };
}
