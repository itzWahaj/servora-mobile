import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Phone } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { TENANT } from "@/constants/tenant";
import {
  parsePhoneNumbers,
  useCallRestaurant,
} from "@/components/CallRestaurantModal";

export { parsePhoneNumbers };

/** Floating call action — shown on every tab, off the bottom-center dial. */
export function QuickCallFab({ blocked = false }: { blocked?: boolean }) {
  const insets = useSafeAreaInsets();
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const phone = restaurant?.phone?.trim() || "";
  const { startCall, modal } = useCallRestaurant(
    phone,
    restaurant?.name || TENANT.displayName
  );

  if (!phone) return null;

  return (
    <View
      pointerEvents={blocked ? "none" : "box-none"}
      style={[styles.wrap, { bottom: Math.max(insets.bottom, 14) + 4 }]}
    >
      <Pressable
        style={[styles.fab, blocked && styles.fabBlocked]}
        onPress={startCall}
        disabled={blocked}
        accessibilityLabel="Call restaurant"
      >
        <Phone size={20} color="#FFFFFF" strokeWidth={2.5} />
      </Pressable>
      {modal}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    right: 16,
    zIndex: 45,
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: "#3A2018",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 6,
  },
  fabBlocked: {
    opacity: 0.35,
  },
});
