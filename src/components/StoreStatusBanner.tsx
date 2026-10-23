import React, { useEffect } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Power } from "lucide-react-native";
import { useRestaurantStore } from "@/stores/useRestaurantStore";

type Props = {
  /** Poll interval for live updates (ms). */
  pollMs?: number;
  compact?: boolean;
};

/**
 * Shows only when the store is closed / orders paused.
 * Hidden while open — no "Open for orders" banner.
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

  // Only render the closed state
  if (isAcceptingOrders !== false) {
    return null;
  }

  return (
    <Pressable
      style={[styles.banner, compact && styles.compact]}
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
    backgroundColor: "#D9362B",
  },
  compact: {
    paddingVertical: 10,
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
