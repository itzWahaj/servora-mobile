import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Bike, Store, MapPin, ChevronDown } from "lucide-react-native";
import { useRouter } from "expo-router";
import { usePrefsStore } from "@/stores/usePrefsStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { TENANT } from "@/constants/tenant";

type Props = {
  /** Compact single-line for tight headers */
  compact?: boolean;
};

/**
 * Delivery / Pickup switcher + destination line for Home, Menu, etc.
 */
export function FulfillmentBar({ compact = false }: Props) {
  const router = useRouter();
  const orderType = usePrefsStore((s) => s.orderType);
  const setOrderType = usePrefsStore((s) => s.setOrderType);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const restaurant = useRestaurantStore((s) => s.restaurant);

  const destination =
    orderType === "pickup"
      ? restaurant?.address ||
        `Collect at ${restaurant?.name || TENANT.displayName}`
      : selectedAddress
        ? `${selectedAddress.label}: ${selectedAddress.address_line_1}`
        : "Add a delivery address";

  const onDestinationPress = () => {
    if (orderType === "delivery") {
      router.push("/profile");
      return;
    }
    // Pickup — open restaurant contact / profile for address
    router.push("/profile");
  };

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact]}>
      <View style={styles.switchRow}>
        <Pressable
          style={[
            styles.chip,
            orderType === "delivery" && styles.chipActive,
          ]}
          onPress={() => setOrderType("delivery")}
          accessibilityRole="button"
          accessibilityState={{ selected: orderType === "delivery" }}
          accessibilityLabel="Delivery"
        >
          <Bike
            size={14}
            color={orderType === "delivery" ? "#FFFFFF" : "#3A2018"}
          />
          <Text
            style={[
              styles.chipText,
              orderType === "delivery" && styles.chipTextActive,
            ]}
          >
            Delivery
          </Text>
        </Pressable>
        <Pressable
          style={[styles.chip, orderType === "pickup" && styles.chipActive]}
          onPress={() => setOrderType("pickup")}
          accessibilityRole="button"
          accessibilityState={{ selected: orderType === "pickup" }}
          accessibilityLabel="Pickup"
        >
          <Store
            size={14}
            color={orderType === "pickup" ? "#FFFFFF" : "#3A2018"}
          />
          <Text
            style={[
              styles.chipText,
              orderType === "pickup" && styles.chipTextActive,
            ]}
          >
            Pickup
          </Text>
        </Pressable>
      </View>

      <Pressable
        style={styles.destRow}
        onPress={onDestinationPress}
        accessibilityRole="button"
        accessibilityLabel={
          orderType === "pickup" ? "Pickup location" : "Delivery address"
        }
      >
        <MapPin size={12} color="#806D63" />
        <Text style={styles.destText} numberOfLines={1}>
          {destination}
        </Text>
        <ChevronDown size={14} color="#806D63" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
    marginTop: 4,
  },
  wrapCompact: {
    gap: 6,
  },
  switchRow: {
    flexDirection: "row",
    gap: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F3EBE3",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  chipActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  chipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3A2018",
  },
  chipTextActive: {
    color: "#FFFFFF",
  },
  destRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minWidth: 0,
  },
  destText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#806D63",
  },
});
