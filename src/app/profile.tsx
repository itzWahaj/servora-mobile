import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Linking,
  TextInput,
  ActivityIndicator,
  Modal,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  MapPin,
  Bell,
  HelpCircle,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Globe,
  X,
  Navigation,
  Gift,
} from "lucide-react-native";
import { useRouter } from "expo-router";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { useFavoritesStore } from "@/stores/useFavoritesStore";
import { deleteAccount, fetchLoyalty } from "@/lib/api";
import { TENANT } from "@/constants/tenant";
import { errorMessage, showAlert, showConfirm } from "@/stores/useAlertStore";
import { ScreenTransition } from "@/components/ScreenTransition";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useCallRestaurant } from "@/components/CallRestaurantModal";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { readDeviceLocation } from "@/lib/deviceLocation";
import {
  cityFromAddress,
  formatOperatingHours,
} from "@/lib/restaurantDisplay";
import { isValidPkMobile, normalizePkMobile } from "@/lib/phone";
import type { Address, LoyaltySummary } from "@/types";

export default function ProfileScreen() {
  const router = useRouter();
  const customer = useAuthStore((s) => s.customer);
  const addresses = useAuthStore((s) => s.addresses);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const setSelectedAddress = useAuthStore((s) => s.setSelectedAddress);
  const logout = useAuthStore((s) => s.logout);
  const addAddress = useAuthStore((s) => s.addAddress);
  const updatePhone = useAuthStore((s) => s.updatePhone);
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const favoriteCount = useFavoritesStore((s) => s.ids.length);
  const syncFavorites = useFavoritesStore((s) => s.syncFromServer);
  const refreshAddresses = useAuthStore((s) => s.refreshAddresses);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);

  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);

  const loadLoyalty = useCallback(async () => {
    if (!customer) {
      setLoyalty(null);
      return;
    }
    try {
      setLoyalty(await fetchLoyalty());
    } catch {
      setLoyalty({
        loyalty_points: customer.loyalty_points ?? 0,
        loyalty_tier: customer.tier,
        orders_count: customer.orders_count ?? 0,
        lifetime_spend: customer.lifetime_spend ?? 0,
        favorites_count: customer.favorites_count ?? favoriteCount,
        points_per_rupees: 100,
      });
    }
  }, [customer, favoriteCount]);

  React.useEffect(() => {
    if (!customer) {
      setLoyalty(null);
      return;
    }
    void syncFavorites();
    void loadLoyalty();
  }, [customer, syncFavorites, loadLoyalty]);

  const onPullRefresh = useCallback(async () => {
    await Promise.all([
      refreshAddresses(),
      syncFavorites(),
      fetchStatus({ force: true }),
      loadLoyalty(),
    ]);
  }, [fetchStatus, loadLoyalty, refreshAddresses, syncFavorites]);
  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  const points = loyalty?.loyalty_points ?? customer?.loyalty_points ?? 0;
  const tier = loyalty?.loyalty_tier ?? customer?.tier ?? "Member";
  const orderCount = loyalty?.orders_count ?? customer?.orders_count ?? 0;
  const lifetimeSpend =
    loyalty?.lifetime_spend ?? customer?.lifetime_spend ?? 0;
  const savedCount = loyalty?.favorites_count ?? favoriteCount;
  const [addressModal, setAddressModal] = useState(false);
  const [addrLabel, setAddrLabel] = useState<Address["label"]>("Home");
  const [addrLine, setAddrLine] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrLat, setAddrLat] = useState<number | null>(null);
  const [addrLng, setAddrLng] = useState<number | null>(null);
  const [addrApproximate, setAddrApproximate] = useState(false);
  const [addrLocating, setAddrLocating] = useState(false);
  const [addrSaving, setAddrSaving] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [phoneModal, setPhoneModal] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [phoneBusy, setPhoneBusy] = useState(false);

  const hasPhone = Boolean(customer?.phone?.trim());

  const openPhoneModal = () => {
    setPhoneDraft(normalizePkMobile(customer?.phone || ""));
    setPhoneError("");
    setPhoneModal(true);
  };

  const handleSavePhone = async () => {
    const normalized = normalizePkMobile(phoneDraft);
    if (!normalized) {
      setPhoneError("Enter your mobile number");
      return;
    }
    if (!isValidPkMobile(normalized)) {
      setPhoneError("Use format 03######### (11 digits)");
      return;
    }
    setPhoneBusy(true);
    setPhoneError("");
    try {
      await updatePhone(normalized);
      setPhoneModal(false);
      showAlert(
        hasPhone ? "Phone number updated." : "Phone number saved.",
        "Profile"
      );
    } catch (e) {
      setPhoneError(
        errorMessage(
          e,
          "Couldn’t save that number. It may already be on another account."
        )
      );
    } finally {
      setPhoneBusy(false);
    }
  };

  const contactPhone = restaurant?.phone || "";
  const contactAddress = restaurant?.address || "";
  const contactHours = formatOperatingHours(restaurant?.operating_hours);
  const contactEmail = restaurant?.email || "";
  const facebookUrl = restaurant?.facebook_url || restaurant?.website || "";
  const instagramUrl = restaurant?.instagram_url || "";
  const restaurantCity = cityFromAddress(restaurant?.address);

  React.useEffect(() => {
    if (!addrCity && restaurantCity) setAddrCity(restaurantCity);
  }, [addrCity, restaurantCity]);

  const { startCall, modal: callModal } = useCallRestaurant(
    contactPhone,
    restaurant?.name || TENANT.displayName
  );

  const resetAddressForm = () => {
    setAddrLine("");
    setAddrLat(null);
    setAddrLng(null);
    setAddrApproximate(false);
    setAddrLabel("Home");
    if (restaurantCity) setAddrCity(restaurantCity);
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

  const handleAddAddress = async () => {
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
      setAddressModal(false);
      resetAddressForm();
    } catch (e) {
      showAlert(errorMessage(e, "Could not save address"), "Address");
    } finally {
      setAddrSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenTransition route="/profile">
      <ScreenHeader
        title="Profile"
        subtitle={customer?.name || "Signed in"}
        showBack
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
      >
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(customer?.name || "CU").slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.customerName}>
              {customer?.name || "Customer"}
            </Text>
            <Pressable
              onPress={openPhoneModal}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={
                hasPhone ? "Edit phone number" : "Add phone number"
              }
            >
              <Text
                style={[
                  styles.customerPhone,
                  !hasPhone && styles.customerPhoneMissing,
                ]}
              >
                {hasPhone
                  ? customer?.phone
                  : "Add phone number"}
              </Text>
              <Text style={styles.phoneHint}>
                {hasPhone ? "Tap to edit" : "Needed for delivery updates"}
              </Text>
            </Pressable>
            <Text style={styles.customerEmail}>
              {customer?.email || "No email on file"}
            </Text>
          </View>
        </View>

        {customer ? (
          <Pressable
            style={styles.loyaltyCard}
            onPress={() => router.push("/rewards")}
            accessibilityRole="button"
            accessibilityLabel="Open rewards"
          >
            <View style={styles.loyaltyTop}>
              <Text style={styles.loyaltyTier}>{tier}</Text>
              <Text style={styles.loyaltyPoints}>{points} pts</Text>
            </View>
            <Text style={styles.loyaltySub}>
              {orderCount} orders · Rs. {lifetimeSpend.toLocaleString()} spent ·{" "}
              {savedCount} saved dishes
            </Text>
            <View style={styles.loyaltyBarTrack}>
              <View
                style={[
                  styles.loyaltyBarFill,
                  {
                    width: `${Math.min(100, (orderCount % 10) * 10 || 8)}%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.loyaltyHint}>
              Earn 1 point per Rs. 100 · unlock VIP after 20 orders
            </Text>
            <View style={styles.rewardsCta}>
              <Gift size={14} color="#D9A51C" />
              <Text style={styles.rewardsCtaText}>Browse rewards</Text>
              <ChevronRight size={14} color="#D9A51C" />
            </View>
          </Pressable>
        ) : null}

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Saved Delivery Addresses</Text>
            <Pressable onPress={() => setAddressModal(true)}>
              <Text style={styles.addAddressText}>+ Add New</Text>
            </Pressable>
          </View>

          <View style={styles.addressesList}>
            {addresses.length === 0 ? (
              <Text style={styles.addressLine}>
                No saved addresses yet. Add one to checkout.
              </Text>
            ) : (
              addresses.map((addr) => {
                const isSelected = selectedAddress?.id === addr.id;
                return (
                  <Pressable
                    key={addr.id}
                    style={[
                      styles.addressRow,
                      isSelected && styles.addressRowSelected,
                    ]}
                    onPress={() => setSelectedAddress(addr)}
                  >
                    <MapPin
                      size={16}
                      color={isSelected ? "#D9A51C" : "#806D63"}
                    />
                    <View style={styles.addressInfo}>
                      <Text style={styles.addressName}>{addr.label}</Text>
                      <Text style={styles.addressLine}>
                        {addr.address_line_1}, {addr.city}
                      </Text>
                    </View>
                    {isSelected && (
                      <Text style={styles.defaultBadge}>Active</Text>
                    )}
                  </Pressable>
                );
              })
            )}
          </View>
        </View>

        <View style={styles.contactCard}>
          <Text style={styles.contactHeading}>
            {restaurant?.name || TENANT.displayName}
          </Text>
          {contactAddress ? (
            <Text style={styles.contactLine}>{contactAddress}</Text>
          ) : null}
          {contactHours ? (
            <Text style={styles.contactLine}>Open {contactHours}</Text>
          ) : null}
          {contactPhone ? (
            <Pressable onPress={startCall}>
              <Text style={styles.contactLink}>{contactPhone}</Text>
            </Pressable>
          ) : null}
          {contactEmail ? (
            <Pressable onPress={() => Linking.openURL(`mailto:${contactEmail}`)}>
              <Text style={styles.contactLink}>{contactEmail}</Text>
            </Pressable>
          ) : null}
        </View>

        {facebookUrl ? (
          <Pressable
            style={styles.facebookCard}
            onPress={() => Linking.openURL(facebookUrl)}
          >
            <View style={styles.facebookLeft}>
              <View style={styles.facebookIcon}>
                <Globe size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.facebookTitle}>Follow on Facebook</Text>
                <Text style={styles.facebookSub} numberOfLines={1}>
                  {facebookUrl.replace(/^https?:\/\//, "")}
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color="#3A2018" />
          </Pressable>
        ) : null}
        {instagramUrl ? (
          <Pressable
            style={styles.facebookCard}
            onPress={() => Linking.openURL(instagramUrl)}
          >
            <View style={styles.facebookLeft}>
              <View style={styles.facebookIcon}>
                <Globe size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.facebookTitle}>Follow on Instagram</Text>
                <Text style={styles.facebookSub} numberOfLines={1}>
                  {instagramUrl.replace(/^https?:\/\//, "")}
                </Text>
              </View>
            </View>
            <ChevronRight size={18} color="#3A2018" />
          </Pressable>
        ) : null}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Preferences</Text>

          <Pressable
            style={styles.settingRow}
            onPress={() => {
              void (async () => {
                try {
                  const {
                    pushNotificationsAvailable,
                    registerForPushNotifications,
                  } = await import("@/lib/pushNotifications");
                  if (!pushNotificationsAvailable()) {
                    showAlert(
                      "Push isn’t available in this build. Order updates still appear live on the Orders tab.",
                      "Notifications"
                    );
                    return;
                  }
                  const token = await registerForPushNotifications();
                  showAlert(
                    token
                      ? "Push alerts enabled. You’ll get order updates when the kitchen changes status (once the server accepts device tokens)."
                      : "Permission wasn’t granted. You can still follow orders live in the app.",
                    "Notifications"
                  );
                } catch (e) {
                  showAlert(
                    errorMessage(
                      e,
                      "Could not enable push. Updates still work on the Orders tab."
                    ),
                    "Notifications"
                  );
                }
              })();
            }}
          >
            <View style={styles.settingLeft}>
              <Bell size={16} color="#806D63" />
              <Text style={styles.settingLabel}>
                Order Status Notifications
              </Text>
            </View>
            <Text style={styles.settingHint}>Tap to enable</Text>
          </Pressable>

          <Pressable
            style={styles.settingRow}
            onPress={() => {
              if (contactPhone) {
                void startCall();
                return;
              }
              if (facebookUrl) {
                void Linking.openURL(facebookUrl);
                return;
              }
              showAlert(
                "No support phone or page is configured for this restaurant yet.",
                "Support"
              );
            }}
          >
            <View style={styles.settingLeft}>
              <HelpCircle size={16} color="#806D63" />
              <Text style={styles.settingLabel}>Live Kitchen & Rider Support</Text>
            </View>
            <ChevronRight size={16} color="#806D63" />
          </Pressable>

          <Pressable
            style={[styles.settingRow, { borderBottomWidth: 0 }]}
            onPress={() => {
              const fromEnv = (
                process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || ""
              ).trim();
              const fromSite = (restaurant?.website || "").trim();
              const url =
                fromEnv ||
                (fromSite
                  ? fromSite.replace(/\/$/, "") + "/privacy"
                  : `${TENANT.apiBaseUrl}/privacy/`);
              void Linking.openURL(url).catch(() => {
                showAlert(
                  "Could not open the privacy policy. Ask the restaurant for their policy link.",
                  "Privacy Policy"
                );
              });
            }}
          >
            <View style={styles.settingLeft}>
              <ShieldCheck size={16} color="#806D63" />
              <Text style={styles.settingLabel}>Privacy Policy & Terms</Text>
            </View>
            <ChevronRight size={16} color="#806D63" />
          </Pressable>
        </View>

        {customer ? (
          <>
            <Pressable
              style={styles.logoutBtn}
              onPress={() => {
                void logout();
              }}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
            >
              <LogOut size={16} color="#D9362B" />
              <Text style={styles.logoutText}>Sign Out</Text>
            </Pressable>
            <Pressable
              style={styles.deleteBtn}
              onPress={() => {
                const needsPassword = customer?.has_usable_password !== false;
                if (needsPassword) {
                  showConfirm({
                    title: "Delete account?",
                    message:
                      "This permanently removes your login for this restaurant. You’ll confirm with your password next.",
                    confirmLabel: "Continue",
                    cancelLabel: "Keep account",
                    destructive: true,
                    onConfirm: () => {
                      setDeletePassword("");
                      setDeleteModal(true);
                    },
                  });
                  return;
                }
                // Google-only — no local password to confirm with.
                showConfirm({
                  title: "Delete account?",
                  message:
                    "This permanently removes your Google-linked login for this restaurant. This can’t be undone.",
                  confirmLabel: "Delete forever",
                  cancelLabel: "Keep account",
                  destructive: true,
                  onConfirm: () => {
                    void (async () => {
                      setDeleteBusy(true);
                      try {
                        await deleteAccount({ confirm: true });
                        await logout();
                        showAlert(
                          "Your account has been deleted.",
                          "Account deleted"
                        );
                      } catch (e) {
                        showAlert(
                          errorMessage(
                            e,
                            "Could not delete the account. Try again or ask support."
                          ),
                          "Delete failed"
                        );
                      } finally {
                        setDeleteBusy(false);
                      }
                    })();
                  },
                });
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete account"
            >
              <Text style={styles.deleteText}>Delete account</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>

      <Modal visible={phoneModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {hasPhone ? "Edit phone" : "Add phone"}
              </Text>
              <Pressable
                onPress={() => !phoneBusy && setPhoneModal(false)}
                accessibilityLabel="Close"
              >
                <X size={20} color="#3A2018" />
              </Pressable>
            </View>
            <Text style={styles.deleteModalCopy}>
              We’ll use this for delivery and order updates. Google sign-in
              doesn’t share your number, so you can add it here.
            </Text>
            <TextInput
              style={[styles.input, phoneError ? styles.inputError : null]}
              placeholder="03#########"
              placeholderTextColor="#806D63"
              keyboardType="phone-pad"
              value={phoneDraft}
              onChangeText={(t) => {
                setPhoneDraft(normalizePkMobile(t));
                setPhoneError("");
              }}
              editable={!phoneBusy}
              maxLength={11}
              autoComplete="tel"
            />
            {phoneError ? (
              <Text style={styles.fieldError}>{phoneError}</Text>
            ) : null}
            <Pressable
              style={[styles.primaryBtn, phoneBusy && { opacity: 0.6 }]}
              disabled={phoneBusy}
              onPress={() => {
                void handleSavePhone();
              }}
            >
              {phoneBusy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Save phone</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={deleteModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Confirm deletion</Text>
              <Pressable
                onPress={() => !deleteBusy && setDeleteModal(false)}
                accessibilityLabel="Close"
              >
                <X size={20} color="#3A2018" />
              </Pressable>
            </View>
            <Text style={styles.deleteModalCopy}>
              Enter your current password to permanently delete this account.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="Current password"
              placeholderTextColor="#806D63"
              secureTextEntry
              value={deletePassword}
              onChangeText={setDeletePassword}
              editable={!deleteBusy}
              autoComplete="password"
            />
            <Pressable
              style={[styles.deleteConfirmBtn, deleteBusy && { opacity: 0.6 }]}
              disabled={deleteBusy || !deletePassword.trim()}
              onPress={() => {
                void (async () => {
                  setDeleteBusy(true);
                  try {
                    await deleteAccount(deletePassword.trim());
                    setDeleteModal(false);
                    await logout();
                    showAlert(
                      "Your account has been deleted.",
                      "Account deleted"
                    );
                  } catch (e) {
                    showAlert(
                      errorMessage(
                        e,
                        "Could not delete the account. Check your password or ask support."
                      ),
                      "Delete failed"
                    );
                  } finally {
                    setDeleteBusy(false);
                  }
                })();
              }}
            >
              {deleteBusy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.deleteConfirmText}>Delete forever</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={addressModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add delivery address</Text>
              <Pressable
                onPress={() => {
                  setAddressModal(false);
                  resetAddressForm();
                }}
              >
                <X size={20} color="#3A2018" />
              </Pressable>
            </View>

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
              onPress={handleUseCurrentLocation}
              disabled={addrLocating}
              accessibilityRole="button"
              accessibilityLabel="Use my current location"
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
              onPress={handleAddAddress}
              disabled={addrSaving}
            >
              {addrSaving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Save Address</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>
      {callModal}
      </ScreenTransition>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFCF7",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
    gap: 14,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 24,
    padding: 16,
    gap: 12,
  },
  loyaltyCard: {
    backgroundColor: "#3A2018",
    borderRadius: 22,
    padding: 16,
    gap: 6,
  },
  loyaltyTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  loyaltyTier: {
    fontSize: 15,
    fontWeight: "900",
    color: "#D9A51C",
  },
  loyaltyPoints: {
    fontSize: 18,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  loyaltySub: {
    fontSize: 11,
    color: "rgba(255,252,247,0.75)",
  },
  loyaltyBarTrack: {
    height: 6,
    backgroundColor: "rgba(255,252,247,0.15)",
    borderRadius: 3,
    marginTop: 6,
    overflow: "hidden",
  },
  loyaltyBarFill: {
    height: 6,
    backgroundColor: "#D9A51C",
    borderRadius: 3,
  },
  loyaltyHint: {
    fontSize: 10,
    color: "rgba(255,252,247,0.55)",
    marginTop: 4,
  },
  rewardsCta: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rewardsCtaText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "800",
    color: "#D9A51C",
  },
  locationBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E9DED5",
    paddingVertical: 12,
    marginBottom: 4,
  },
  locationBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  pinHint: {
    fontSize: 11,
    color: "#806D63",
    lineHeight: 15,
    marginTop: -2,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#3A2018",
  },
  profileInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: 15,
    fontWeight: "900",
    color: "#2B1A15",
  },
  customerPhone: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 2,
  },
  customerPhoneMissing: {
    color: "#8A5A28",
    fontWeight: "700",
  },
  phoneHint: {
    fontSize: 10,
    fontWeight: "600",
    color: "#D9A51C",
    marginTop: 2,
    marginBottom: 2,
  },
  customerEmail: {
    fontSize: 11,
    color: "#806D63",
  },
  inputError: {
    borderWidth: 1,
    borderColor: "#D9362B",
  },
  fieldError: {
    color: "#D9362B",
    fontSize: 11,
    fontWeight: "600",
    marginTop: -2,
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 22,
    padding: 14,
    gap: 8,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
  },
  addAddressText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#D9A51C",
  },
  authTabs: {
    flexDirection: "row",
    backgroundColor: "#F5EDE4",
    borderRadius: 12,
    padding: 4,
    marginBottom: 8,
  },
  authTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
  },
  authTabActive: {
    backgroundColor: "#FFFFFF",
  },
  authTabText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#806D63",
  },
  authTabTextActive: {
    color: "#3A2018",
  },
  input: {
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#2B1A15",
    fontSize: 13,
  },
  errorText: {
    color: "#D9362B",
    fontSize: 11,
    fontWeight: "600",
  },
  primaryBtn: {
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 4,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 13,
  },
  addressesList: {
    gap: 8,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F5EDE4",
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "transparent",
  },
  addressRowSelected: {
    borderColor: "#D9A51C",
    backgroundColor: "rgba(217, 165, 28, 0.1)",
  },
  addressInfo: {
    flex: 1,
  },
  addressName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2B1A15",
  },
  addressLine: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 1,
  },
  defaultBadge: {
    fontSize: 9,
    fontWeight: "800",
    color: "#D9A51C",
    backgroundColor: "rgba(217, 165, 28, 0.2)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  contactCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
    gap: 4,
  },
  contactHeading: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
    marginBottom: 4,
  },
  contactLine: {
    fontSize: 12,
    color: "#806D63",
    lineHeight: 17,
  },
  contactLink: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3A2018",
    marginTop: 2,
  },
  facebookCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
  },
  facebookLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  facebookIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#3A2018",
    alignItems: "center",
    justifyContent: "center",
  },
  facebookTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  facebookSub: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 2,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  settingLabel: {
    fontSize: 12,
    color: "#2B1A15",
    fontWeight: "600",
  },
  settingHint: {
    fontSize: 11,
    color: "#806D63",
    fontWeight: "700",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(217, 54, 43, 0.08)",
    borderColor: "rgba(217, 54, 43, 0.25)",
    borderWidth: 1,
    paddingVertical: 12,
    borderRadius: 16,
    marginTop: 6,
  },
  logoutText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#D9362B",
  },
  deleteBtn: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    marginTop: 4,
  },
  deleteText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#806D63",
    textDecorationLine: "underline",
  },
  deleteModalCopy: {
    fontSize: 13,
    color: "#5C463C",
    lineHeight: 18,
  },
  deleteConfirmBtn: {
    marginTop: 6,
    backgroundColor: "#D9362B",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  deleteConfirmText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(43, 26, 21, 0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFCF7",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 10,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#3A2018",
  },
  labelRow: {
    flexDirection: "row",
    gap: 8,
  },
  labelChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
  },
  labelChipActive: {
    backgroundColor: "#3A2018",
  },
  labelChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#806D63",
  },
  labelChipTextActive: {
    color: "#FFFFFF",
  },
});
