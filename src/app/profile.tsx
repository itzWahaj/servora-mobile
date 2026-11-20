import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Switch,
  Linking,
  TextInput,
  ActivityIndicator,
  Modal,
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
} from "lucide-react-native";
import { useAuthStore } from "@/stores/useAuthStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { useFavoritesStore } from "@/stores/useFavoritesStore";
import { fetchLoyalty } from "@/lib/api";
import { BRAND } from "@/constants/brand";
import { errorMessage, showAlert } from "@/stores/useAlertStore";
import type { Address, LoyaltySummary } from "@/types";

export default function ProfileScreen() {
  const customer = useAuthStore((s) => s.customer);
  const addresses = useAuthStore((s) => s.addresses);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const setSelectedAddress = useAuthStore((s) => s.setSelectedAddress);
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const logout = useAuthStore((s) => s.logout);
  const addAddress = useAuthStore((s) => s.addAddress);
  const isAuthLoading = useAuthStore((s) => s.isAuthLoading);
  const authError = useAuthStore((s) => s.authError);
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const favoriteCount = useFavoritesStore((s) => s.ids.length);
  const syncFavorites = useFavoritesStore((s) => s.syncFromServer);

  const [notifications, setNotifications] = useState(true);
  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);

  React.useEffect(() => {
    if (!customer) {
      setLoyalty(null);
      return;
    }
    void syncFavorites();
    void fetchLoyalty()
      .then(setLoyalty)
      .catch(() =>
        setLoyalty({
          loyalty_points: customer.loyalty_points ?? 0,
          loyalty_tier: customer.tier,
          orders_count: customer.orders_count ?? 0,
          lifetime_spend: customer.lifetime_spend ?? 0,
          favorites_count: customer.favorites_count ?? favoriteCount,
          points_per_rupees: 100,
        })
      );
  }, [customer, syncFavorites, favoriteCount]);

  const points = loyalty?.loyalty_points ?? customer?.loyalty_points ?? 0;
  const tier = loyalty?.loyalty_tier ?? customer?.tier ?? "Member";
  const orderCount = loyalty?.orders_count ?? customer?.orders_count ?? 0;
  const lifetimeSpend =
    loyalty?.lifetime_spend ?? customer?.lifetime_spend ?? 0;
  const savedCount = loyalty?.favorites_count ?? favoriteCount;
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const [addressModal, setAddressModal] = useState(false);
  const [addrLabel, setAddrLabel] = useState<Address["label"]>("Home");
  const [addrLine, setAddrLine] = useState("");
  const [addrCity, setAddrCity] = useState("Faisalabad");
  const [addrSaving, setAddrSaving] = useState(false);

  const contactPhone = restaurant?.phone || BRAND.phone;
  const contactAddress = restaurant?.address || BRAND.address;
  const facebookUrl = restaurant?.facebook_url || BRAND.facebookUrl;
  const instagramUrl = restaurant?.instagram_url || BRAND.instagramUrl;

  const handleAuth = async () => {
    setFormError(null);
    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        if (!fullName.trim()) {
          setFormError("Full name is required");
          return;
        }
        await register({
          email,
          password,
          full_name: fullName,
          phone,
        });
      }
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Authentication failed");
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
        city: addrCity || "Faisalabad",
      });
      setAddressModal(false);
      setAddrLine("");
    } catch (e) {
      showAlert(errorMessage(e, "Could not save address"), "Address");
    } finally {
      setAddrSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Profile & Account</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(customer?.name || "Guest").slice(0, 2).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.customerName}>
              {customer?.name || "Guest"}
            </Text>
            <Text style={styles.customerPhone}>
              {customer?.phone || "No phone on file"}
            </Text>
            <Text style={styles.customerEmail}>
              {customer?.email || "Sign in to sync your account"}
            </Text>
          </View>
        </View>

        {customer ? (
          <View style={styles.loyaltyCard}>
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
          </View>
        ) : null}

        {!customer ? (
          <View style={styles.sectionCard}>
            <View style={styles.authTabs}>
              <Pressable
                style={[styles.authTab, mode === "login" && styles.authTabActive]}
                onPress={() => setMode("login")}
              >
                <Text
                  style={[
                    styles.authTabText,
                    mode === "login" && styles.authTabTextActive,
                  ]}
                >
                  Sign In
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.authTab,
                  mode === "register" && styles.authTabActive,
                ]}
                onPress={() => setMode("register")}
              >
                <Text
                  style={[
                    styles.authTabText,
                    mode === "register" && styles.authTabTextActive,
                  ]}
                >
                  Create Account
                </Text>
              </Pressable>
            </View>

            {mode === "register" ? (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Full name"
                  placeholderTextColor="#806D63"
                  value={fullName}
                  onChangeText={setFullName}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Phone (optional)"
                  placeholderTextColor="#806D63"
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                />
              </>
            ) : null}

            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor="#806D63"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor="#806D63"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            {(formError || authError) && (
              <Text style={styles.errorText}>{formError || authError}</Text>
            )}

            <Pressable
              style={styles.primaryBtn}
              onPress={handleAuth}
              disabled={isAuthLoading}
            >
              {isAuthLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === "login" ? "Sign In" : "Create Account"}
                </Text>
              )}
            </Pressable>
          </View>
        ) : (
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
        )}

        <View style={styles.contactCard}>
          <Text style={styles.contactHeading}>
            {restaurant?.name || BRAND.name}
          </Text>
          <Text style={styles.contactLine}>{contactAddress}</Text>
          <Text style={styles.contactLine}>Open {BRAND.hours}</Text>
          <Pressable onPress={() => Linking.openURL(`tel:${contactPhone}`)}>
            <Text style={styles.contactLink}>{contactPhone}</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`mailto:${BRAND.email}`)}>
            <Text style={styles.contactLink}>{BRAND.email}</Text>
          </Pressable>
        </View>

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
              <Text style={styles.facebookSub}>facebook.com/thefoodieslounge</Text>
            </View>
          </View>
          <ChevronRight size={18} color="#3A2018" />
        </Pressable>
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
              <Text style={styles.facebookSub}>{BRAND.instagramHandle}</Text>
            </View>
          </View>
          <ChevronRight size={18} color="#3A2018" />
        </Pressable>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Preferences</Text>

          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Bell size={16} color="#806D63" />
              <Text style={styles.settingLabel}>
                Order Status Push Notifications
              </Text>
            </View>
            <Switch
              value={notifications}
              onValueChange={setNotifications}
              trackColor={{ false: "#E9DED5", true: "#D9A51C" }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            style={styles.settingRow}
            onPress={() => Linking.openURL(facebookUrl)}
          >
            <View style={styles.settingLeft}>
              <HelpCircle size={16} color="#806D63" />
              <Text style={styles.settingLabel}>Live Kitchen & Rider Support</Text>
            </View>
            <ChevronRight size={16} color="#806D63" />
          </Pressable>

          <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
            <View style={styles.settingLeft}>
              <ShieldCheck size={16} color="#806D63" />
              <Text style={styles.settingLabel}>Privacy Policy & Terms</Text>
            </View>
            <ChevronRight size={16} color="#806D63" />
          </View>
        </View>

        {customer ? (
          <Pressable
            style={styles.logoutBtn}
            onPress={() => {
              void logout();
            }}
          >
            <LogOut size={16} color="#D9362B" />
            <Text style={styles.logoutText}>Sign Out</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      <Modal visible={addressModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add delivery address</Text>
              <Pressable onPress={() => setAddressModal(false)}>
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

            <TextInput
              style={styles.input}
              placeholder="Street address"
              placeholderTextColor="#806D63"
              value={addrLine}
              onChangeText={setAddrLine}
            />
            <TextInput
              style={styles.input}
              placeholder="City"
              placeholderTextColor="#806D63"
              value={addrCity}
              onChangeText={setAddrCity}
            />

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFCF7",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#3A2018",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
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
  customerEmail: {
    fontSize: 11,
    color: "#806D63",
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
