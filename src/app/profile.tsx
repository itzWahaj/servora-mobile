import React from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Switch,
  Linking,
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
} from "lucide-react-native";
import { useAuthStore } from "@/stores/useAuthStore";
import { BRAND } from "@/constants/brand";

export default function ProfileScreen() {
  const customer = useAuthStore((s) => s.customer);
  const addresses = useAuthStore((s) => s.addresses);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const setSelectedAddress = useAuthStore((s) => s.setSelectedAddress);

  const [notifications, setNotifications] = React.useState(true);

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
        {/* Profile Avatar Card */}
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

        {/* Saved Delivery Addresses */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Saved Delivery Addresses</Text>
            <Text style={styles.addAddressText}>+ Add New</Text>
          </View>

          <View style={styles.addressesList}>
            {addresses.length === 0 ? (
              <Text style={styles.addressLine}>
                No saved addresses yet.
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

        {/* Restaurant contact */}
        <View style={styles.contactCard}>
          <Text style={styles.contactHeading}>{BRAND.name}</Text>
          <Text style={styles.contactLine}>{BRAND.address}</Text>
          <Text style={styles.contactLine}>Open {BRAND.hours}</Text>
          <Pressable onPress={() => Linking.openURL(`tel:${BRAND.phone}`)}>
            <Text style={styles.contactLink}>{BRAND.phone}</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`tel:${BRAND.phoneAlt}`)}>
            <Text style={styles.contactLink}>{BRAND.phoneAlt}</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openURL(`mailto:${BRAND.email}`)}>
            <Text style={styles.contactLink}>{BRAND.email}</Text>
          </Pressable>
        </View>

        {/* Follow us */}
        <Pressable
          style={styles.facebookCard}
          onPress={() => Linking.openURL(BRAND.facebookUrl)}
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
          onPress={() => Linking.openURL(BRAND.instagramUrl)}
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

        {/* App Settings */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Preferences</Text>

          <View style={styles.settingRow}>
            <View style={styles.settingLeft}>
              <Bell size={16} color="#806D63" />
              <Text style={styles.settingLabel}>Order Status Push Notifications</Text>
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
            onPress={() => Linking.openURL(BRAND.facebookUrl)}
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

        {/* Logout Button */}
        <Pressable
          style={styles.logoutBtn}
          onPress={() => alert("Logged out of customer session.")}
        >
          <LogOut size={16} color="#D9362B" />
          <Text style={styles.logoutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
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
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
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
  tierBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(217, 165, 28, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  tierText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#D9A51C",
  },
  rewardCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F5EDE4",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
  },
  rewardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  rewardLogo: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  rewardTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  rewardSub: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 1,
  },
  pointsText: {
    color: "#D9A51C",
    fontWeight: "800",
  },
  redeemBtn: {
    backgroundColor: "#3A2018",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  redeemBtnText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 22,
    padding: 14,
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
    marginBottom: 4,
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
    marginBottom: 4,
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
});
