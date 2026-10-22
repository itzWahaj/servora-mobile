import React, { useEffect } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Clock, Power } from "lucide-react-native";
import { useRestaurantStore } from "@/stores/useRestaurantStore";

type Props = {
  /** Poll interval for live updates (ms). Default 20s. */
  pollMs?: number;
  compact?: boolean;
};

/**
 * Live banner driven by admin "Orders Paused" / Online toggle (Django).
 */
export function StoreStatusBanner({ pollMs = 8_000, compact }: Props) {
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const isAcceptingOrders = useRestaurantStore((s) => s.isAcceptingOrders);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);

  useEffect(() => {
    void fetchStatus({ force: true });
    const id = setInterval(() => {
      void fetchStatus({ force: true });
    }, pollMs);
    return () => clearInterval(id);
  }, [fetchStatus, pollMs]);

  if (isAcceptingOrders === null && !restaurant) {
    return null;
  }

  const open = isAcceptingOrders === true;
  const eta = restaurant?.estimated_delivery_minutes ?? 25;

  if (open) {
    return (
      <View style={[styles.banner, styles.bannerOpen, compact && styles.compact]}>
        <View style={styles.dotOpen} />
        <Clock size={14} color="#4D8A35" />
        <Text style={styles.textOpen}>
          Open for orders · ~{eta} min delivery
        </Text>
      </View>
    );
  }

  return (
    <Pressable
      style={[styles.banner, styles.bannerClosed, compact && styles.compact]}
      onPress={() => void fetchStatus({ force: true })}
    >
      <Power size={14} color="#FFFFFF" />
      <View style={styles.closedCopy}>
        <Text style={styles.textClosedTitle}>Orders paused — store closed</Text>
        {!compact && (
          <Text style={styles.textClosedSub}>
            You can still add items to your cart. Place Order stays locked until
            we reopen.
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  compact: {
    paddingVertical: 10,
  },
  bannerOpen: {
    backgroundColor: "#EAF4E6",
    borderWidth: 1,
    borderColor: "#C5DDBB",
  },
  bannerClosed: {
    backgroundColor: "#D9362B",
  },
  dotOpen: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#4D8A35",
  },
  textOpen: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: "#2F5C22",
  },
  closedCopy: {
    flex: 1,
    gap: 2,
  },
  textClosedTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  textClosedSub: {
    fontSize: 11,
    fontWeight: "500",
    color: "rgba(255,255,255,0.9)",
    lineHeight: 15,
  },
});
