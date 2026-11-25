import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { Bike, MapPin, Navigation, Store } from "lucide-react-native";
import { TENANT } from "@/constants/tenant";
import { getTenantLogo } from "@/constants/tenantLogo";
import { formatGeocodedAddress } from "@/lib/formatGeocodedAddress";
import { cityFromAddress } from "@/lib/restaurantDisplay";
import { errorMessage, showAlert } from "@/stores/useAlertStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { usePrefsStore } from "@/stores/usePrefsStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import type { Address, OrderType } from "@/types";

type Step = "type" | "address";

/**
 * Post-login gate: choose Delivery vs Pickup, then (for delivery)
 * pick a saved address or add one manually / via GPS.
 */
export function FulfillmentGate() {
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const addresses = useAuthStore((s) => s.addresses);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const setSelectedAddress = useAuthStore((s) => s.setSelectedAddress);
  const addAddress = useAuthStore((s) => s.addAddress);

  const orderType = usePrefsStore((s) => s.orderType);
  const setOrderType = usePrefsStore((s) => s.setOrderType);
  const fulfillmentSetupDone = usePrefsStore((s) => s.fulfillmentSetupDone);
  const setFulfillmentSetupDone = usePrefsStore(
    (s) => s.setFulfillmentSetupDone
  );

  const needsAddressOnly =
    fulfillmentSetupDone &&
    orderType === "delivery" &&
    !selectedAddress;

  const [step, setStep] = useState<Step>(
    needsAddressOnly ? "address" : "type"
  );
  const [draftType, setDraftType] = useState<OrderType>(
    orderType === "pickup" ? "pickup" : "delivery"
  );
  const [showForm, setShowForm] = useState(addresses.length === 0);
  const [street, setStreet] = useState("");
  const [city, setCity] = useState(
    () => cityFromAddress(restaurant?.address) || ""
  );
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [approximate, setApproximate] = useState(false);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const brandLogo = getTenantLogo(restaurant?.logo_url);
  const displayName = restaurant?.name || TENANT.displayName;
  const pickupAddress =
    restaurant?.address?.trim() ||
    "Pickup at the counter — ask staff when you arrive";

  const formValid = useMemo(() => {
    return street.trim().length >= 5 && city.trim().length >= 2;
  }, [street, city]);

  const canContinueAddress =
    !saving &&
    (showForm ? formValid : Boolean(selectedAddress));

  const finishSetup = () => {
    setFulfillmentSetupDone(true);
  };

  const continueFromType = () => {
    setOrderType(draftType);
    if (draftType === "pickup") {
      finishSetup();
      return;
    }
    if (selectedAddress) {
      finishSetup();
      return;
    }
    setShowForm(addresses.length === 0);
    setStep("address");
  };

  const useDeviceLocation = async () => {
    try {
      setLocating(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        showAlert(
          "Location permission is required to fill your address.",
          "Location"
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const latitude = Math.round(pos.coords.latitude * 1e6) / 1e6;
      const longitude = Math.round(pos.coords.longitude * 1e6) / 1e6;
      setLat(latitude);
      setLng(longitude);

      const places = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      const place = places[0];
      if (place) {
        const formatted = formatGeocodedAddress(place, {
          latitude,
          longitude,
        });
        setStreet(formatted.street);
        setCity(formatted.city || city);
        setApproximate(formatted.approximate);
      } else {
        setStreet(`Near ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        setApproximate(true);
      }
      setShowForm(true);
    } catch (e) {
      showAlert(
        errorMessage(
          e,
          "Could not read your location. Enter the address manually."
        ),
        "Location"
      );
    } finally {
      setLocating(false);
    }
  };

  const saveAndContinue = async () => {
    if (selectedAddress && !showForm) {
      finishSetup();
      return;
    }
    if (!formValid) {
      showAlert(
        "Enter a street address and city to continue.",
        "Delivery address"
      );
      setShowForm(true);
      return;
    }
    try {
      setSaving(true);
      await addAddress({
        label: "Home",
        address_line_1: street.trim(),
        city: city.trim(),
        latitude: lat,
        longitude: lng,
      });
      finishSetup();
    } catch (e) {
      showAlert(errorMessage(e, "Could not save address."), "Address");
    } finally {
      setSaving(false);
    }
  };

  const selectSaved = (addr: Address) => {
    setSelectedAddress(addr);
    setShowForm(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <View style={styles.logoWrap}>
              <Image
                source={brandLogo}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.brand}>{displayName}</Text>
            <Text style={styles.tagline}>
              {step === "type"
                ? "How would you like your order?"
                : "Where should we deliver?"}
            </Text>
          </View>

          <View style={styles.card}>
            {step === "type" ? (
              <>
                <Pressable
                  style={[
                    styles.choice,
                    draftType === "delivery" && styles.choiceActive,
                  ]}
                  onPress={() => setDraftType("delivery")}
                >
                  <View
                    style={[
                      styles.choiceIcon,
                      draftType === "delivery" && styles.choiceIconActive,
                    ]}
                  >
                    <Bike
                      size={22}
                      color={draftType === "delivery" ? "#FFF8EC" : "#3A2018"}
                    />
                  </View>
                  <View style={styles.choiceCopy}>
                    <Text
                      style={[
                        styles.choiceTitle,
                        draftType === "delivery" && styles.choiceTitleActive,
                      ]}
                    >
                      Delivery
                    </Text>
                    <Text
                      style={[
                        styles.choiceSub,
                        draftType === "delivery" && styles.choiceSubActive,
                      ]}
                    >
                      We’ll bring it to your door
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  style={[
                    styles.choice,
                    draftType === "pickup" && styles.choiceActive,
                  ]}
                  onPress={() => setDraftType("pickup")}
                >
                  <View
                    style={[
                      styles.choiceIcon,
                      draftType === "pickup" && styles.choiceIconActive,
                    ]}
                  >
                    <Store
                      size={22}
                      color={draftType === "pickup" ? "#FFF8EC" : "#3A2018"}
                    />
                  </View>
                  <View style={styles.choiceCopy}>
                    <Text
                      style={[
                        styles.choiceTitle,
                        draftType === "pickup" && styles.choiceTitleActive,
                      ]}
                    >
                      Pickup
                    </Text>
                    <Text
                      style={[
                        styles.choiceSub,
                        draftType === "pickup" && styles.choiceSubActive,
                      ]}
                    >
                      Collect from the lounge
                    </Text>
                  </View>
                </Pressable>

                {draftType === "pickup" ? (
                  <View style={styles.pickupBox}>
                    <Store size={14} color="#3A2018" />
                    <Text style={styles.pickupText}>{pickupAddress}</Text>
                  </View>
                ) : null}

                <Pressable
                  style={styles.primaryBtn}
                  onPress={continueFromType}
                >
                  <Text style={styles.primaryBtnText}>Continue</Text>
                </Pressable>
              </>
            ) : (
              <>
                {!needsAddressOnly ? (
                  <Pressable
                    onPress={() => setStep("type")}
                    hitSlop={8}
                    style={styles.backLinkWrap}
                  >
                    <Text style={styles.backLink}>
                      ← Change delivery / pickup
                    </Text>
                  </Pressable>
                ) : null}

                {addresses.length > 0 && !showForm ? (
                  <>
                    <Text style={styles.sectionLabel}>Saved addresses</Text>
                    {addresses.map((addr) => (
                      <Pressable
                        key={addr.id}
                        style={[
                          styles.addrChip,
                          selectedAddress?.id === addr.id &&
                            styles.addrChipActive,
                        ]}
                        onPress={() => selectSaved(addr)}
                      >
                        <MapPin
                          size={14}
                          color={
                            selectedAddress?.id === addr.id
                              ? "#FFF8EC"
                              : "#3A2018"
                          }
                        />
                        <View style={styles.addrChipCopy}>
                          <Text
                            style={[
                              styles.addrChipTitle,
                              selectedAddress?.id === addr.id &&
                                styles.addrChipTitleActive,
                            ]}
                          >
                            {addr.label}
                          </Text>
                          <Text
                            style={[
                              styles.addrChipSub,
                              selectedAddress?.id === addr.id &&
                                styles.addrChipSubActive,
                            ]}
                            numberOfLines={2}
                          >
                            {addr.address_line_1}, {addr.city}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                    <Pressable
                      onPress={() => setShowForm(true)}
                      style={styles.secondaryBtn}
                    >
                      <Text style={styles.secondaryBtnText}>
                        Add a new address
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    <Pressable
                      style={styles.locationBtn}
                      onPress={() => void useDeviceLocation()}
                      disabled={locating}
                    >
                      {locating ? (
                        <ActivityIndicator color="#3A2018" />
                      ) : (
                        <Navigation size={16} color="#3A2018" />
                      )}
                      <Text style={styles.locationBtnText}>
                        {locating
                          ? "Getting location…"
                          : "Use my current location"}
                      </Text>
                    </Pressable>

                    <Text style={styles.orManual}>or enter manually</Text>

                    <TextInput
                      placeholder="Street address / landmark"
                      placeholderTextColor="#806D63"
                      value={street}
                      onChangeText={(t) => {
                        setStreet(t);
                        setApproximate(false);
                      }}
                      style={styles.input}
                      multiline
                    />
                    <TextInput
                      placeholder="City"
                      placeholderTextColor="#806D63"
                      value={city}
                      onChangeText={setCity}
                      style={styles.input}
                    />
                    {approximate ? (
                      <Text style={styles.hint}>
                        Map found an approximate area — add house/street or a
                        nearby landmark so the rider can find you.
                      </Text>
                    ) : null}
                    {lat != null && lng != null ? (
                      <Text style={styles.coords}>
                        Pin saved: {lat.toFixed(5)}, {lng.toFixed(5)}
                      </Text>
                    ) : null}
                    {addresses.length > 0 ? (
                      <Pressable onPress={() => setShowForm(false)}>
                        <Text style={styles.backLink}>
                          Use a saved address instead
                        </Text>
                      </Pressable>
                    ) : null}
                  </>
                )}

                <Pressable
                  style={[
                    styles.primaryBtn,
                    !canContinueAddress && styles.primaryBtnDisabled,
                  ]}
                  onPress={() => void saveAndContinue()}
                  disabled={!canContinueAddress}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFF8EC" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {showForm ? "Save & continue" : "Continue"}
                    </Text>
                  )}
                </Pressable>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFCF7" },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
    justifyContent: "center",
  },
  hero: { alignItems: "center", marginBottom: 22 },
  logoWrap: {
    width: 88,
    height: 88,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 14,
  },
  logo: { width: 70, height: 70 },
  brand: {
    fontSize: 22,
    fontWeight: "900",
    color: "#2B1A15",
    textAlign: "center",
  },
  tagline: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#806D63",
    textAlign: "center",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 18,
    gap: 12,
  },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#E9DED5",
    backgroundColor: "#FFFCF7",
  },
  choiceActive: {
    borderColor: "#3A2018",
    backgroundColor: "#3A2018",
  },
  choiceIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  choiceIconActive: {
    backgroundColor: "rgba(255,248,236,0.16)",
  },
  choiceCopy: { flex: 1 },
  choiceTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#3A2018",
  },
  choiceTitleActive: { color: "#FFF8EC" },
  choiceSub: {
    marginTop: 2,
    fontSize: 12,
    color: "#806D63",
  },
  choiceSubActive: { color: "rgba(255,248,236,0.75)" },
  pickupBox: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
  },
  pickupText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: "#3A2018",
  },
  primaryBtn: {
    marginTop: 4,
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnDisabled: { opacity: 0.45 },
  primaryBtnText: {
    color: "#FFF8EC",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  secondaryBtn: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E0D4C8",
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryBtnText: {
    color: "#3A2018",
    fontSize: 13,
    fontWeight: "700",
  },
  backLinkWrap: { marginBottom: 2 },
  backLink: {
    fontSize: 13,
    fontWeight: "700",
    color: "#806D63",
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#806D63",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  addrChip: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E9DED5",
    backgroundColor: "#FFFCF7",
  },
  addrChipActive: {
    borderColor: "#3A2018",
    backgroundColor: "#3A2018",
  },
  addrChipCopy: { flex: 1 },
  addrChipTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#3A2018",
  },
  addrChipTitleActive: { color: "#FFF8EC" },
  addrChipSub: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
    color: "#806D63",
  },
  addrChipSubActive: { color: "rgba(255,248,236,0.78)" },
  locationBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#D9A51C",
    backgroundColor: "#FFF8EC",
  },
  locationBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  orManual: {
    textAlign: "center",
    fontSize: 12,
    color: "#806D63",
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#3A2018",
    backgroundColor: "#FFFCF7",
    minHeight: 48,
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
    color: "#A67C00",
  },
  coords: {
    fontSize: 11,
    color: "#806D63",
  },
});
