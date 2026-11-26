import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated, {
  Easing,
  FadeInDown,
  FadeInRight,
  FadeOutLeft,
  FadeOutUp,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import * as Location from "expo-location";
import { Bike, ChevronLeft, MapPin, Navigation, Store } from "lucide-react-native";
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

const SPRING = { damping: 18, stiffness: 220, mass: 0.85 };
const EASE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Post-login gate only: choose Delivery vs Pickup, then (for delivery)
 * pick / add an address. Never shown before AuthGate.
 */
export function FulfillmentGate() {
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const addresses = useAuthStore((s) => s.addresses);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const setSelectedAddress = useAuthStore((s) => s.setSelectedAddress);
  const addAddress = useAuthStore((s) => s.addAddress);
  const logout = useAuthStore((s) => s.logout);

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
  const [segWidth, setSegWidth] = useState(0);

  const pillX = useSharedValue(0);
  const heroPulse = useSharedValue(0);

  useEffect(() => {
    heroPulse.value = withTiming(1, { duration: 700, easing: EASE });
  }, [heroPulse]);

  useEffect(() => {
    if (segWidth <= 0) return;
    const half = segWidth / 2;
    pillX.value = withSpring(draftType === "pickup" ? half : 0, SPRING);
  }, [draftType, pillX, segWidth]);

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
      const msg = errorMessage(e, "Could not save address.");
      const authFail =
        /auth|credential|unauthorized|401|sign in|token|session/i.test(msg);
      if (authFail) {
        showAlert(
          "Your session expired. Please sign in again to continue.",
          "Sign in required"
        );
        void logout();
        return;
      }
      showAlert(msg, "Address");
    } finally {
      setSaving(false);
    }
  };

  const selectSaved = (addr: Address) => {
    setSelectedAddress(addr);
    setShowForm(false);
  };

  const onSegLayout = (e: LayoutChangeEvent) => {
    setSegWidth(e.nativeEvent.layout.width);
  };

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: segWidth > 0 ? segWidth / 2 : undefined,
  }));

  const heroStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + heroPulse.value * 0.65,
    transform: [
      { translateY: (1 - heroPulse.value) * 16 },
      { scale: 0.96 + heroPulse.value * 0.04 },
    ],
  }));

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.backdrop} pointerEvents="none">
        <View style={styles.blobTop} />
        <View style={styles.blobBottom} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.hero, heroStyle]}>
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
                ? "How do you want your food today?"
                : "Where should we bring it?"}
            </Text>

            <View style={styles.stepDots}>
              <View
                style={[styles.dot, step === "type" && styles.dotActive]}
              />
              <View style={styles.dotLine} />
              <View
                style={[
                  styles.dot,
                  step === "address" && styles.dotActive,
                  draftType === "pickup" && step === "type" && styles.dotMuted,
                ]}
              />
            </View>
          </Animated.View>

          <Animated.View
            layout={LinearTransition.springify().damping(18)}
            style={styles.card}
          >
            {step === "type" ? (
              <Animated.View
                key="type"
                entering={FadeInDown.duration(320).easing(EASE)}
                exiting={FadeOutLeft.duration(180)}
                style={styles.panel}
              >
                <View style={styles.segTrack} onLayout={onSegLayout}>
                  {segWidth > 0 ? (
                    <Animated.View style={[styles.segPill, pillStyle]} />
                  ) : null}
                  <Pressable
                    style={styles.segBtn}
                    onPress={() => setDraftType("delivery")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draftType === "delivery" }}
                  >
                    <Bike
                      size={18}
                      color={draftType === "delivery" ? "#FFF8EC" : "#806D63"}
                    />
                    <Text
                      style={[
                        styles.segText,
                        draftType === "delivery" && styles.segTextActive,
                      ]}
                    >
                      Delivery
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.segBtn}
                    onPress={() => setDraftType("pickup")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draftType === "pickup" }}
                  >
                    <Store
                      size={18}
                      color={draftType === "pickup" ? "#FFF8EC" : "#806D63"}
                    />
                    <Text
                      style={[
                        styles.segText,
                        draftType === "pickup" && styles.segTextActive,
                      ]}
                    >
                      Pickup
                    </Text>
                  </Pressable>
                </View>

                <Animated.View
                  key={draftType}
                  entering={FadeInRight.duration(280).easing(EASE)}
                  style={styles.detailCard}
                >
                  {draftType === "delivery" ? (
                    <>
                      <View style={styles.detailIcon}>
                        <Bike size={22} color="#3A2018" />
                      </View>
                      <Text style={styles.detailTitle}>Brought to your door</Text>
                      <Text style={styles.detailBody}>
                        Add an address next — we’ll use it for this and future
                        orders.
                      </Text>
                    </>
                  ) : (
                    <>
                      <View style={styles.detailIcon}>
                        <Store size={22} color="#3A2018" />
                      </View>
                      <Text style={styles.detailTitle}>Collect in lounge</Text>
                      <Text style={styles.detailBody}>{pickupAddress}</Text>
                    </>
                  )}
                </Animated.View>

                <Pressable
                  style={styles.primaryBtn}
                  onPress={continueFromType}
                >
                  <Text style={styles.primaryBtnText}>
                    {draftType === "pickup"
                      ? "Continue with pickup"
                      : "Continue to address"}
                  </Text>
                </Pressable>
              </Animated.View>
            ) : (
              <Animated.View
                key="address"
                entering={FadeInDown.duration(320).easing(EASE)}
                exiting={FadeOutUp.duration(180)}
                style={styles.panel}
              >
                {!needsAddressOnly ? (
                  <Pressable
                    onPress={() => setStep("type")}
                    hitSlop={8}
                    style={styles.backRow}
                  >
                    <ChevronLeft size={18} color="#806D63" />
                    <Text style={styles.backLink}>Delivery / pickup</Text>
                  </Pressable>
                ) : null}

                {addresses.length > 0 && !showForm ? (
                  <>
                    <Text style={styles.sectionLabel}>Saved addresses</Text>
                    {addresses.map((addr, i) => (
                      <Animated.View
                        key={addr.id}
                        entering={FadeInDown.delay(i * 40).duration(260)}
                      >
                        <Pressable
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
                      </Animated.View>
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
                        <Text style={styles.backLinkCenter}>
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
              </Animated.View>
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFCF7" },
  flex: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  blobTop: {
    position: "absolute",
    top: -80,
    right: -60,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "rgba(217,165,28,0.12)",
  },
  blobBottom: {
    position: "absolute",
    bottom: -40,
    left: -70,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(58,32,24,0.06)",
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
    justifyContent: "center",
  },
  hero: { alignItems: "center", marginBottom: 20 },
  logoWrap: {
    width: 92,
    height: 92,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginBottom: 14,
    shadowColor: "#3A2018",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  logo: { width: 72, height: 72 },
  brand: {
    fontSize: 24,
    fontWeight: "900",
    color: "#2B1A15",
    textAlign: "center",
    letterSpacing: -0.4,
  },
  tagline: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: "#806D63",
    textAlign: "center",
    paddingHorizontal: 12,
  },
  stepDots: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 16,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E0D4C8",
  },
  dotActive: {
    backgroundColor: "#D9A51C",
    width: 18,
  },
  dotMuted: {
    opacity: 0.35,
  },
  dotLine: {
    width: 28,
    height: 2,
    borderRadius: 1,
    backgroundColor: "#E9DED5",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 18,
    shadowColor: "#3A2018",
    shadowOpacity: 0.06,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 2,
  },
  panel: {
    gap: 12,
  },
  segTrack: {
    flexDirection: "row",
    backgroundColor: "#F5EDE4",
    borderRadius: 16,
    padding: 4,
    position: "relative",
  },
  segPill: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 12,
    backgroundColor: "#3A2018",
  },
  segBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    zIndex: 1,
  },
  segText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#806D63",
  },
  segTextActive: {
    color: "#FFF8EC",
  },
  detailCard: {
    backgroundColor: "#FFFCF7",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 16,
    gap: 8,
    alignItems: "flex-start",
  },
  detailIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#FFF4DE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  detailTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#2B1A15",
  },
  detailBody: {
    fontSize: 13,
    lineHeight: 19,
    color: "#806D63",
  },
  primaryBtn: {
    marginTop: 4,
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  primaryBtnDisabled: { opacity: 0.45 },
  primaryBtnText: {
    color: "#FFF8EC",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 0.2,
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
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginBottom: 2,
  },
  backLink: {
    fontSize: 13,
    fontWeight: "700",
    color: "#806D63",
  },
  backLinkCenter: {
    fontSize: 13,
    fontWeight: "700",
    color: "#806D63",
    textAlign: "center",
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
