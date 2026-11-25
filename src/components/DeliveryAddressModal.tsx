import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { MapPin, Navigation, Plus, X } from "lucide-react-native";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { errorMessage, showAlert } from "@/stores/useAlertStore";
import { readDeviceLocation } from "@/lib/deviceLocation";
import { cityFromAddress } from "@/lib/restaurantDisplay";
import type { Address } from "@/types";

type Props = {
  visible: boolean;
  onClose: () => void;
};

/**
 * Pick a saved delivery address or add a new one — used from Home/Menu header.
 */
export function DeliveryAddressModal({ visible, onClose }: Props) {
  const addresses = useAuthStore((s) => s.addresses);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const setSelectedAddress = useAuthStore((s) => s.setSelectedAddress);
  const addAddress = useAuthStore((s) => s.addAddress);
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const restaurantCity = cityFromAddress(restaurant?.address);

  const [adding, setAdding] = useState(false);
  const [addrLabel, setAddrLabel] = useState<Address["label"]>("Home");
  const [addrLine, setAddrLine] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrLat, setAddrLat] = useState<number | null>(null);
  const [addrLng, setAddrLng] = useState<number | null>(null);
  const [addrApproximate, setAddrApproximate] = useState(false);
  const [addrLocating, setAddrLocating] = useState(false);
  const [addrSaving, setAddrSaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      setAdding(false);
      setAddrLine("");
      setAddrLat(null);
      setAddrLng(null);
      setAddrApproximate(false);
      setAddrLabel("Home");
      setAddrCity(restaurantCity || "");
      return;
    }
    if (!addrCity && restaurantCity) setAddrCity(restaurantCity);
    // Open straight into the form when nothing is saved yet.
    if (addresses.length === 0) setAdding(true);
  }, [visible, restaurantCity, addresses.length, addrCity]);

  const resetForm = () => {
    setAddrLine("");
    setAddrLat(null);
    setAddrLng(null);
    setAddrApproximate(false);
    setAddrLabel("Home");
    setAddrCity(restaurantCity || "");
  };

  const handleUseCurrentLocation = async () => {
    setAddrLocating(true);
    try {
      const loc = await readDeviceLocation(addrCity || restaurantCity || "");
      setAddrLine(loc.street);
      setAddrCity(loc.city || addrCity || restaurantCity || "");
      setAddrLat(loc.latitude);
      setAddrLng(loc.longitude);
      setAddrApproximate(loc.approximate);
    } catch (e) {
      showAlert(
        errorMessage(
          e,
          "Could not read your location. Enter the address manually."
        ),
        "Location"
      );
    } finally {
      setAddrLocating(false);
    }
  };

  const handleSave = async () => {
    if (!addrLine.trim()) {
      showAlert("Enter a street address", "Address");
      return;
    }
    setAddrSaving(true);
    try {
      await addAddress({
        label: addrLabel,
        address_line_1: addrLine,
        city: addrCity || restaurantCity || "City",
        latitude: addrLat,
        longitude: addrLng,
      });
      resetForm();
      setAdding(false);
      onClose();
    } catch (e) {
      showAlert(errorMessage(e, "Could not save address"), "Address");
    } finally {
      setAddrSaving(false);
    }
  };

  const handleSelect = (addr: Address) => {
    setSelectedAddress(addr);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>
              {adding ? "Add delivery address" : "Delivery address"}
            </Text>
            <Pressable
              onPress={() => {
                if (adding && addresses.length > 0) {
                  setAdding(false);
                  resetForm();
                  return;
                }
                onClose();
              }}
              hitSlop={8}
              accessibilityLabel="Close"
            >
              <X size={20} color="#3A2018" />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!adding ? (
              <>
                {addresses.length === 0 ? (
                  <Text style={styles.empty}>
                    No saved addresses yet. Add one to get delivery.
                  </Text>
                ) : (
                  addresses.map((addr) => {
                    const isSelected = selectedAddress?.id === addr.id;
                    return (
                      <Pressable
                        key={addr.id}
                        style={[
                          styles.addrRow,
                          isSelected && styles.addrRowSelected,
                        ]}
                        onPress={() => handleSelect(addr)}
                      >
                        <MapPin
                          size={16}
                          color={isSelected ? "#D9A51C" : "#806D63"}
                        />
                        <View style={styles.addrCopy}>
                          <Text style={styles.addrName}>{addr.label}</Text>
                          <Text style={styles.addrLine}>
                            {addr.address_line_1}
                            {addr.city ? `, ${addr.city}` : ""}
                          </Text>
                        </View>
                        {isSelected ? (
                          <Text style={styles.activeBadge}>Active</Text>
                        ) : null}
                      </Pressable>
                    );
                  })
                )}

                <Pressable
                  style={styles.addBtn}
                  onPress={() => setAdding(true)}
                >
                  <Plus size={16} color="#3A2018" />
                  <Text style={styles.addBtnText}>Add another location</Text>
                </Pressable>
              </>
            ) : (
              <>
                <View style={styles.labelRow}>
                  {(["Home", "Work", "Other"] as const).map((label) => (
                    <Pressable
                      key={label}
                      style={[
                        styles.labelChip,
                        addrLabel === label && styles.labelChipActive,
                      ]}
                      onPress={() => setAddrLabel(label)}
                    >
                      <Text
                        style={[
                          styles.labelChipText,
                          addrLabel === label && styles.labelChipTextActive,
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Pressable
                  style={styles.locationBtn}
                  onPress={() => void handleUseCurrentLocation()}
                  disabled={addrLocating}
                >
                  {addrLocating ? (
                    <ActivityIndicator color="#3A2018" />
                  ) : (
                    <>
                      <Navigation size={16} color="#3A2018" />
                      <Text style={styles.locationBtnText}>
                        Use my current location
                      </Text>
                    </>
                  )}
                </Pressable>

                <TextInput
                  style={styles.input}
                  placeholder="Street address"
                  placeholderTextColor="#806D63"
                  value={addrLine}
                  onChangeText={(t) => {
                    setAddrLine(t);
                    setAddrApproximate(false);
                  }}
                />
                <TextInput
                  style={styles.input}
                  placeholder="City"
                  placeholderTextColor="#806D63"
                  value={addrCity}
                  onChangeText={setAddrCity}
                />
                {addrLat != null && addrLng != null ? (
                  <Text style={styles.pinHint}>
                    {addrApproximate
                      ? "Approximate pin saved from GPS — edit the street if needed."
                      : `Pin saved: ${addrLat.toFixed(5)}, ${addrLng.toFixed(5)}`}
                  </Text>
                ) : null}

                <Pressable
                  style={styles.primaryBtn}
                  onPress={() => void handleSave()}
                  disabled={addrSaving}
                >
                  {addrSaving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Save address</Text>
                  )}
                </Pressable>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(43, 26, 21, 0.35)",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    backgroundColor: "#FFFCF7",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "82%",
    paddingBottom: 28,
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E9DED5",
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: "#2B1A15",
    letterSpacing: -0.2,
  },
  scroll: {
    maxHeight: 480,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 10,
  },
  empty: {
    fontSize: 13,
    color: "#806D63",
    fontWeight: "600",
    paddingVertical: 8,
  },
  addrRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  addrRowSelected: {
    borderColor: "#D9A51C",
    backgroundColor: "#FFF8EC",
  },
  addrCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  addrName: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
  },
  addrLine: {
    fontSize: 12,
    fontWeight: "600",
    color: "#806D63",
    lineHeight: 17,
  },
  activeBadge: {
    fontSize: 10,
    fontWeight: "800",
    color: "#8A5A28",
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderStyle: "dashed",
    backgroundColor: "#FFFFFF",
    marginTop: 4,
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  labelRow: {
    flexDirection: "row",
    gap: 8,
  },
  labelChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F3EBE3",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  labelChipActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  labelChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3A2018",
  },
  labelChipTextActive: {
    color: "#FFFFFF",
  },
  locationBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
    minHeight: 46,
  },
  locationBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#3A2018",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E9DED5",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: "#2B1A15",
  },
  pinHint: {
    fontSize: 11,
    fontWeight: "600",
    color: "#806D63",
    lineHeight: 16,
  },
  primaryBtn: {
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 4,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
});
