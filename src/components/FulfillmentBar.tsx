import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Modal,
} from "react-native";
import {
  Bike,
  Store,
  MapPin,
  ChevronDown,
  Check,
} from "lucide-react-native";
import { usePrefsStore } from "@/stores/usePrefsStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { TENANT } from "@/constants/tenant";
import { DeliveryAddressModal } from "@/components/DeliveryAddressModal";

type Props = {
  /** Kept for callers; home always uses the compact web-style row. */
  compact?: boolean;
};

/**
 * Compact fulfillment line (web / Foodpanda style):
 *   📍 Delivery to ▾
 *      Home · address…  · ~30 min
 *
 * Tap the title to switch Delivery ↔ Pickup.
 * Tap the address (delivery) to change destination.
 */
export function FulfillmentBar(_props: Props) {
  const orderType = usePrefsStore((s) => s.orderType);
  const setOrderType = usePrefsStore((s) => s.setOrderType);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);

  const isPickup = orderType === "pickup";
  const etaMins = restaurant?.estimated_delivery_minutes ?? 30;

  const title = isPickup ? "Pickup at" : "Delivery to";

  const placeName = isPickup
    ? restaurant?.name || TENANT.displayName
    : selectedAddress?.label || "Address";

  const placeDetail = isPickup
    ? restaurant?.address || "Restaurant counter"
    : selectedAddress
      ? [selectedAddress.address_line_1, selectedAddress.city]
          .filter(Boolean)
          .join(", ")
      : "Add a delivery address";

  const etaLabel = isPickup
    ? `ready ~${Math.max(15, Math.round(etaMins * 0.6))} min`
    : `eta ~${etaMins} min`;

  const openDestination = () => {
    if (isPickup) {
      setModeOpen(true);
      return;
    }
    setAddressModalOpen(true);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable
          style={styles.pinWrap}
          onPress={() => setModeOpen(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Change order type, currently ${title}`}
        >
          <MapPin size={16} color="#3A2018" strokeWidth={2.4} />
        </Pressable>

        <View style={styles.copy}>
          <Pressable
            style={styles.titleRow}
            onPress={() => setModeOpen(true)}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Change order type, currently ${title}`}
          >
            <Text style={styles.title}>{title}</Text>
            <ChevronDown size={14} color="#2B1A15" strokeWidth={2.6} />
          </Pressable>

          <Pressable
            onPress={openDestination}
            accessibilityRole="button"
            accessibilityLabel={placeDetail}
          >
            <Text style={styles.subtitle} numberOfLines={1}>
              <Text style={styles.placeStrong}>{placeName}</Text>
              {" · "}
              {placeDetail}
              {" · "}
              {etaLabel}
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal
        visible={modeOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModeOpen(false)}
      >
        <View style={styles.modeOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setModeOpen(false)}
          />
          <View style={styles.modeSheet}>
            <Text style={styles.modeSheetTitle}>How do you want it?</Text>

            <Pressable
              style={[
                styles.modeOption,
                !isPickup && styles.modeOptionActive,
              ]}
              onPress={() => {
                setOrderType("delivery");
                setModeOpen(false);
              }}
            >
              <View style={styles.modeIcon}>
                <Bike size={16} color={!isPickup ? "#FFF8EC" : "#3A2018"} />
              </View>
              <View style={styles.modeCopy}>
                <Text
                  style={[
                    styles.modeLabel,
                    !isPickup && styles.modeLabelActive,
                  ]}
                >
                  Delivery
                </Text>
                <Text
                  style={[
                    styles.modeHint,
                    !isPickup && styles.modeHintActive,
                  ]}
                >
                  Bring it to your address
                </Text>
              </View>
              {!isPickup ? <Check size={16} color="#D9A51C" /> : null}
            </Pressable>

            <Pressable
              style={[styles.modeOption, isPickup && styles.modeOptionActive]}
              onPress={() => {
                setOrderType("pickup");
                setModeOpen(false);
              }}
            >
              <View style={styles.modeIcon}>
                <Store size={16} color={isPickup ? "#FFF8EC" : "#3A2018"} />
              </View>
              <View style={styles.modeCopy}>
                <Text
                  style={[
                    styles.modeLabel,
                    isPickup && styles.modeLabelActive,
                  ]}
                >
                  Pickup
                </Text>
                <Text
                  style={[styles.modeHint, isPickup && styles.modeHintActive]}
                >
                  Collect at the restaurant
                </Text>
              </View>
              {isPickup ? <Check size={16} color="#D9A51C" /> : null}
            </Pressable>

            {!isPickup ? (
              <Pressable
                style={styles.changeAddressBtn}
                onPress={() => {
                  setModeOpen(false);
                  setAddressModalOpen(true);
                }}
              >
                <Text style={styles.changeAddressText}>Change address</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Modal>

      <DeliveryAddressModal
        visible={addressModalOpen}
        onClose={() => setAddressModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: "100%",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 2,
    minWidth: 0,
  },
  pinWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    alignSelf: "flex-start",
  },
  title: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#806D63",
    lineHeight: 16,
  },
  placeStrong: {
    fontWeight: "700",
    color: "#5C463C",
  },
  modeOverlay: {
    flex: 1,
    backgroundColor: "rgba(43, 26, 21, 0.4)",
    justifyContent: "flex-end",
  },
  modeSheet: {
    backgroundColor: "#FFFCF7",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 8,
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  modeSheetTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#2B1A15",
    marginBottom: 4,
  },
  modeOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  modeOptionActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  modeIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,248,236,0.12)",
  },
  modeCopy: {
    flex: 1,
    minWidth: 0,
  },
  modeLabel: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
  },
  modeLabelActive: {
    color: "#FFF8EC",
  },
  modeHint: {
    marginTop: 1,
    fontSize: 11,
    fontWeight: "500",
    color: "#806D63",
  },
  modeHintActive: {
    color: "rgba(255,248,236,0.65)",
  },
  changeAddressBtn: {
    marginTop: 4,
    alignItems: "center",
    paddingVertical: 10,
  },
  changeAddressText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#D9A51C",
  },
});
