import React from "react";
import { Pressable, StyleSheet, Linking, View } from "react-native";
import { Phone } from "lucide-react-native";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { useCartStore } from "@/stores/useCartStore";
import { BRAND } from "@/constants/brand";

/** Floating “call the lounge” action — common on restaurant apps. */
export function QuickCallFab() {
  const phone = useRestaurantStore((s) => s.restaurant?.phone) || BRAND.phone;
  const itemCount = useCartStore((s) => s.getItemCount());

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, itemCount > 0 && styles.wrapRaised]}
    >
      <Pressable
        style={styles.fab}
        onPress={() => Linking.openURL(`tel:${phone}`)}
        accessibilityLabel="Call restaurant"
      >
        <Phone size={20} color="#FFFFFF" strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    right: 16,
    bottom: 100,
    zIndex: 40,
  },
  wrapRaised: {
    bottom: 168,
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
});
