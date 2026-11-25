import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Bike, Store, MapPin, ChevronDown } from "lucide-react-native";
import { usePrefsStore } from "@/stores/usePrefsStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { TENANT } from "@/constants/tenant";
import { DeliveryAddressModal } from "@/components/DeliveryAddressModal";

type Props = {
  /** Tighter vertical spacing when nested under another header */
  compact?: boolean;
};

/**
 * Delivery / Pickup switcher + destination line for Home, Menu, etc.
 */
export function FulfillmentBar({ compact = false }: Props) {
  const orderType = usePrefsStore((s) => s.orderType);
  const setOrderType = usePrefsStore((s) => s.setOrderType);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const [addressModalOpen, setAddressModalOpen] = useState(false);

  const isPickup = orderType === "pickup";

  const destLabel = isPickup
    ? "Pickup"
    : selectedAddress?.label || "Delivery";

  const destDetail = isPickup
    ? restaurant?.address ||
      `Collect at ${restaurant?.name || TENANT.displayName}`
    : selectedAddress
      ? [selectedAddress.address_line_1, selectedAddress.city]
          .filter(Boolean)
          .join(", ")
      : "Add a delivery address";

  const destRow = (
    <>
      <MapPin size={14} color="#8A5A28" style={styles.destPin} />
      <View style={styles.destCopy}>
        <Text style={styles.destLabel} numberOfLines={1}>
          {destLabel}
        </Text>
        <Text style={styles.destDetail} numberOfLines={2}>
          {destDetail}
        </Text>
      </View>
      {!isPickup ? <ChevronDown size={16} color="#806D63" /> : null}
    </>
  );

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

      {isPickup ? (
        <View
          style={styles.destRow}
          accessibilityLabel="Pickup location"
        >
          {destRow}
        </View>
      ) : (
        <Pressable
          style={styles.destRow}
          onPress={() => setAddressModalOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Delivery address"
        >
          {destRow}
        </Pressable>
      )}

      <DeliveryAddressModal
        visible={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  wrapCompact: {
    gap: 8,
  },
  switchRow: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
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
    gap: 10,
    minWidth: 0,
    width: "100%",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "#F8F1EA",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  destPin: {
    marginTop: 1,
  },
  destCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  destLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#8A5A28",
    letterSpacing: 0.2,
    textTransform: "uppercase",
  },
  destDetail: {
    fontSize: 13,
    fontWeight: "600",
    color: "#2B1A15",
    lineHeight: 18,
  },
});
