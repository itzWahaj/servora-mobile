import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Trash2,
  Plus,
  Minus,
  MapPin,
  CreditCard,
  Banknote,
  Smartphone,
  ChevronRight,
  ShieldCheck,
  ShoppingBag,
  Bike,
  Store,
  Sparkles,
  MessageSquare,
} from "lucide-react-native";
import { useCartStore } from "@/stores/useCartStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useOrderStore } from "@/stores/useOrderStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { useMenuStore } from "@/stores/useMenuStore";
import { usePrefsStore } from "@/stores/usePrefsStore";
import { StoreStatusBanner } from "@/components/StoreStatusBanner";
import { resolveMenuImageUrl } from "@/lib/menuImages";
import { PaymentMethod } from "@/types";

const TIP_PRESETS = [0, 50, 100, 150];

export default function CartScreen() {
  const router = useRouter();
  const {
    items,
    removeItem,
    updateQuantity,
    clearCart,
    addItem,
    getSubtotal,
    getDeliveryFee,
    getTax,
    getTaxRate,
    getTotal,
    getTip,
    getPayableTotal,
    getMinOrderAmount,
    meetsMinOrder,
  } = useCartStore();

  const customer = useAuthStore((s) => s.customer);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const placeOrder = useOrderStore((s) => s.placeOrder);
  const isPlacing = useOrderStore((s) => s.isPlacing);
  const isAcceptingOrders = useRestaurantStore((s) => s.isAcceptingOrders);
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const fetchStoreStatus = useRestaurantStore((s) => s.fetchStatus);
  const categories = useMenuStore((s) => s.categories);
  const menuItems = useMenuStore((s) => s.menuItems);

  const orderType = usePrefsStore((s) => s.orderType);
  const setOrderType = usePrefsStore((s) => s.setOrderType);
  const riderTip = usePrefsStore((s) => s.riderTip);
  const setRiderTip = usePrefsStore((s) => s.setRiderTip);
  const kitchenNotes = usePrefsStore((s) => s.kitchenNotes);
  const setKitchenNotes = usePrefsStore((s) => s.setKitchenNotes);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [voucherCode, setVoucherCode] = useState("");

  useEffect(() => {
    void fetchStoreStatus();
  }, [fetchStoreStatus]);

  const subtotal = getSubtotal();
  const deliveryFee = getDeliveryFee();
  const tax = getTax();
  const taxPct = Math.round(getTaxRate() * 100);
  const tip = getTip();
  const foodTotal = getTotal();
  const grandTotal = getPayableTotal();
  const minOrder = getMinOrderAmount();
  const belowMin = !meetsMinOrder();
  const etaMins = restaurant?.estimated_delivery_minutes ?? 30;

  const upsells = useMemo(() => {
    const inCart = new Set(items.map((i) => i.menu_item.id));
    return menuItems
      .filter(
        (m) =>
          !inCart.has(m.id) &&
          (m.is_featured ||
            (m.tags || []).some((t) =>
              /side|drink|fries|add.?on|shake|soft/i.test(t)
            ) ||
            /fries|drink|shake|sauce|dip/i.test(m.name))
      )
      .slice(0, 6);
  }, [items, menuItems]);

  const handleApplyVoucher = () => {
    if (!voucherCode.trim()) return;
    alert("No active voucher matches that code.");
  };

  const handlePlaceOrder = async () => {
    if (items.length === 0) return;
    await fetchStoreStatus({ force: true });
    if (useRestaurantStore.getState().isAcceptingOrders !== true) {
      alert("Orders are paused — the store is closed right now.");
      return;
    }
    if (!customer) {
      alert("Sign in from Profile to place an order.");
      router.push("/profile");
      return;
    }
    if (orderType === "delivery" && !selectedAddress) {
      alert("Add a delivery address in Profile before placing an order.");
      router.push("/profile");
      return;
    }
    if (belowMin) {
      alert(`Minimum order is Rs. ${minOrder}. Add a few more items.`);
      return;
    }

    try {
      await placeOrder({
        items,
        address: selectedAddress,
        paymentMethod,
        orderType,
        specialInstructions: kitchenNotes.trim(),
        tipAmount: tip,
      });
      clearCart();
      router.push("/orders");
    } catch (e) {
      alert(e instanceof Error ? e.message : "Could not place order");
    }
  };

  if (items.length === 0) {
    return (
      <SafeAreaView style={styles.emptyContainer} edges={["top"]}>
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconBg}>
            <ShoppingBag size={40} color="#3A2018" />
          </View>
          <Text style={styles.emptyTitle}>Your Cart is Hungry</Text>
          <Text style={styles.emptySubtitle}>
            Explore our pizzas, fries, and paratha rolls to start your feast.
          </Text>
          <Pressable
            style={styles.exploreBtn}
            onPress={() => router.push("/menu")}
          >
            <Text style={styles.exploreBtnText}>Browse Full Menu</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const storeClosed = isAcceptingOrders === false;
  const placeDisabled = isPlacing || storeClosed || belowMin;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Review & Checkout</Text>
        <Pressable onPress={clearCart}>
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
      </View>

      <StoreStatusBanner />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Delivery vs Pickup */}
        <View style={styles.fulfillmentRow}>
          <Pressable
            style={[
              styles.fulfillmentBtn,
              orderType === "delivery" && styles.fulfillmentActive,
            ]}
            onPress={() => setOrderType("delivery")}
          >
            <Bike
              size={16}
              color={orderType === "delivery" ? "#FFFFFF" : "#3A2018"}
            />
            <Text
              style={[
                styles.fulfillmentText,
                orderType === "delivery" && styles.fulfillmentTextActive,
              ]}
            >
              Delivery
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.fulfillmentBtn,
              orderType === "pickup" && styles.fulfillmentActive,
            ]}
            onPress={() => setOrderType("pickup")}
          >
            <Store
              size={16}
              color={orderType === "pickup" ? "#FFFFFF" : "#3A2018"}
            />
            <Text
              style={[
                styles.fulfillmentText,
                orderType === "pickup" && styles.fulfillmentTextActive,
              ]}
            >
              Pickup
            </Text>
          </Pressable>
        </View>

        {orderType === "delivery" ? (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeaderLeft}>
                <MapPin size={16} color="#3A2018" />
                <Text style={styles.cardTitle}>Delivery Address</Text>
              </View>
              <Pressable onPress={() => router.push("/profile")}>
                <Text style={styles.editLink}>
                  {selectedAddress ? "Change" : "Add"}
                </Text>
              </Pressable>
            </View>
            {selectedAddress ? (
              <>
                <Text style={styles.addressLabel}>{selectedAddress.label}</Text>
                <Text style={styles.addressDetail}>
                  {selectedAddress.address_line_1}, {selectedAddress.city}
                </Text>
              </>
            ) : (
              <Text style={styles.addressDetail}>
                {customer
                  ? "No delivery address yet — add one in Profile."
                  : "Sign in and add a delivery address in Profile."}
              </Text>
            )}
            <Text style={styles.deliveryEstimate}>
              Estimated arrival: ~{etaMins} minutes
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.cardHeaderLeft}>
              <Store size={16} color="#3A2018" />
              <Text style={styles.cardTitle}>Pickup at lounge</Text>
            </View>
            <Text style={styles.addressDetail}>
              {restaurant?.address || "Main D Ground Near Baba Tikka, Faisalabad"}
            </Text>
            <Text style={styles.deliveryEstimate}>
              Ready in ~{Math.max(15, Math.round(etaMins * 0.6))} minutes
            </Text>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your Order ({items.length} items)</Text>
          <View style={styles.itemsList}>
            {items.map((item) => (
              <View key={item.cart_id} style={styles.cartItemRow}>
                <Image
                  source={{
                    uri: resolveMenuImageUrl(item.menu_item, categories),
                  }}
                  style={styles.cartItemImg}
                />
                <View style={styles.cartItemInfo}>
                  <Text style={styles.cartItemName}>{item.menu_item.name}</Text>
                  {item.selected_modifiers.length > 0 && (
                    <Text style={styles.cartItemModifiers}>
                      +{" "}
                      {item.selected_modifiers
                        .map((m) => m.modifier_name)
                        .join(", ")}
                    </Text>
                  )}
                  {item.notes ? (
                    <Text style={styles.cartItemNotes}>&quot;{item.notes}&quot;</Text>
                  ) : null}
                  <Text style={styles.cartItemPrice}>Rs. {item.item_total}</Text>
                </View>
                <View style={styles.qtyControl}>
                  <Pressable
                    style={styles.qtyBtn}
                    onPress={() =>
                      updateQuantity(item.cart_id, item.quantity - 1)
                    }
                  >
                    {item.quantity === 1 ? (
                      <Trash2 size={13} color="#D9362B" />
                    ) : (
                      <Minus size={13} color="#3A2018" />
                    )}
                  </Pressable>
                  <Text style={styles.qtyNumber}>{item.quantity}</Text>
                  <Pressable
                    style={styles.qtyBtn}
                    onPress={() =>
                      updateQuantity(item.cart_id, item.quantity + 1)
                    }
                  >
                    <Plus size={13} color="#3A2018" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>

        {upsells.length > 0 && (
          <View style={styles.card}>
            <View style={styles.cardHeaderLeft}>
              <Sparkles size={14} color="#D9A51C" />
              <Text style={styles.cardTitle}>Complete your meal</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.upsellRow}
            >
              {upsells.map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.upsellCard}
                  onPress={() => addItem(item, [], 1)}
                >
                  <Image
                    source={{ uri: resolveMenuImageUrl(item, categories) }}
                    style={styles.upsellImg}
                  />
                  <Text style={styles.upsellName} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={styles.upsellPrice}>+ Rs. {item.price}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.cardHeaderLeft}>
            <MessageSquare size={14} color="#3A2018" />
            <Text style={styles.cardTitle}>Kitchen notes</Text>
          </View>
          <TextInput
            placeholder="e.g. Extra spicy, no onions, ring doorbell…"
            placeholderTextColor="#806D63"
            value={kitchenNotes}
            onChangeText={setKitchenNotes}
            style={styles.notesInput}
            multiline
          />
        </View>

        {orderType === "delivery" && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Rider tip (cash)</Text>
            <View style={styles.tipRow}>
              {TIP_PRESETS.map((n) => (
                <Pressable
                  key={n}
                  style={[styles.tipChip, riderTip === n && styles.tipChipActive]}
                  onPress={() => setRiderTip(n)}
                >
                  <Text
                    style={[
                      styles.tipChipText,
                      riderTip === n && styles.tipChipTextActive,
                    ]}
                  >
                    {n === 0 ? "None" : `Rs. ${n}`}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Voucher / Promo Code</Text>
          <View style={styles.voucherRow}>
            <TextInput
              placeholder="Enter promo code"
              placeholderTextColor="#806D63"
              value={voucherCode}
              onChangeText={setVoucherCode}
              autoCapitalize="characters"
              style={styles.voucherInput}
            />
            <Pressable style={styles.applyBtn} onPress={handleApplyVoucher}>
              <Text style={styles.applyBtnText}>Apply</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payment Method</Text>
          <View style={styles.paymentOptions}>
            {(
              [
                ["cod", "Cash on Delivery", Banknote],
                ["jazzcash", "JazzCash Mobile", Smartphone],
                ["easypaisa", "EasyPaisa Wallet", Smartphone],
                ["stripe", "Debit / Credit Card", CreditCard],
              ] as const
            ).map(([method, label, Icon]) => (
              <Pressable
                key={method}
                style={[
                  styles.payOption,
                  paymentMethod === method && styles.payOptionActive,
                ]}
                onPress={() => setPaymentMethod(method)}
              >
                <Icon size={16} color="#3A2018" />
                <Text style={styles.payOptionText}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill Breakdown</Text>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Subtotal</Text>
            <Text style={styles.billValue}>Rs. {subtotal}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>
              {orderType === "pickup" ? "Pickup" : "Delivery fee"}
            </Text>
            <Text style={styles.billValue}>
              {deliveryFee === 0 ? "Free" : `Rs. ${deliveryFee}`}
            </Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Sales tax ({taxPct}%)</Text>
            <Text style={styles.billValue}>Rs. {tax}</Text>
          </View>
          {tip > 0 && (
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Rider tip</Text>
              <Text style={styles.billValue}>Rs. {tip}</Text>
            </View>
          )}
          {belowMin ? (
            <Text style={styles.minOrderHint}>
              Minimum order Rs. {minOrder} (Rs. {minOrder - subtotal} more needed)
            </Text>
          ) : null}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Payable</Text>
            <Text style={styles.totalValue}>Rs. {grandTotal}</Text>
          </View>
          {tip > 0 && (
            <Text style={styles.tipNote}>
              Tip Rs. {tip} is stored on the order · food Rs. {foodTotal}
            </Text>
          )}
        </View>

        <View style={styles.securityRow}>
          <ShieldCheck size={14} color="#4D8A35" />
          <Text style={styles.securityText}>
            Cart saved on this device · kitchen gets live updates
          </Text>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.bottomTotalLabel}>Total Amount</Text>
          <Text style={styles.bottomTotalValue}>Rs. {grandTotal}</Text>
        </View>
        <Pressable
          style={[
            styles.placeOrderBtn,
            placeDisabled && styles.placeOrderBtnDisabled,
          ]}
          onPress={handlePlaceOrder}
          disabled={placeDisabled}
        >
          {isPlacing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Text style={styles.placeOrderBtnText}>
                {storeClosed
                  ? "Store Closed"
                  : belowMin
                    ? `Min Rs. ${minOrder}`
                    : orderType === "pickup"
                      ? "Place Pickup Order"
                      : "Place Order Now"}
              </Text>
              {!storeClosed && !belowMin ? (
                <ChevronRight size={18} color="#FFFFFF" strokeWidth={3} />
              ) : null}
            </>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFCF7" },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  headerTitle: { fontSize: 18, fontWeight: "900", color: "#3A2018" },
  clearText: { fontSize: 12, fontWeight: "700", color: "#D9362B" },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 120, gap: 14 },
  fulfillmentRow: { flexDirection: "row", gap: 10 },
  fulfillmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 16,
    paddingVertical: 12,
  },
  fulfillmentActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  fulfillmentText: { fontSize: 13, fontWeight: "800", color: "#3A2018" },
  fulfillmentTextActive: { color: "#FFFFFF" },
  card: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 22,
    padding: 14,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  cardHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
    marginBottom: 0,
  },
  editLink: { fontSize: 11, fontWeight: "700", color: "#D9A51C" },
  addressLabel: { fontSize: 13, fontWeight: "700", color: "#2B1A15" },
  addressDetail: { fontSize: 11, color: "#806D63", marginTop: 2 },
  deliveryEstimate: {
    fontSize: 11,
    color: "#D9A51C",
    fontWeight: "700",
    marginTop: 6,
  },
  itemsList: { gap: 12, marginTop: 6 },
  cartItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  cartItemImg: { width: 56, height: 56, borderRadius: 14 },
  cartItemInfo: { flex: 1 },
  cartItemName: { fontSize: 13, fontWeight: "800", color: "#2B1A15" },
  cartItemModifiers: { fontSize: 10, color: "#806D63", marginTop: 2 },
  cartItemNotes: {
    fontSize: 10,
    color: "#D9A51C",
    fontStyle: "italic",
    marginTop: 2,
  },
  cartItemPrice: {
    fontSize: 12,
    fontWeight: "800",
    color: "#3A2018",
    marginTop: 3,
  },
  qtyControl: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5EDE4",
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 8,
  },
  qtyBtn: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyNumber: { fontSize: 12, fontWeight: "800", color: "#2B1A15" },
  upsellRow: { gap: 10, paddingTop: 4 },
  upsellCard: {
    width: 110,
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    padding: 8,
    gap: 4,
  },
  upsellImg: { width: "100%", height: 70, borderRadius: 10 },
  upsellName: { fontSize: 11, fontWeight: "700", color: "#2B1A15" },
  upsellPrice: { fontSize: 11, fontWeight: "800", color: "#3A2018" },
  notesInput: {
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#2B1A15",
    fontSize: 12,
    minHeight: 64,
    textAlignVertical: "top",
  },
  tipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  tipChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
  },
  tipChipActive: { backgroundColor: "#3A2018" },
  tipChipText: { fontSize: 12, fontWeight: "700", color: "#806D63" },
  tipChipTextActive: { color: "#FFFFFF" },
  voucherRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  voucherInput: {
    flex: 1,
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: "#2B1A15",
    fontSize: 12,
  },
  applyBtn: {
    backgroundColor: "#3A2018",
    paddingHorizontal: 16,
    justifyContent: "center",
    borderRadius: 14,
  },
  applyBtnText: { color: "#FFFFFF", fontWeight: "900", fontSize: 12 },
  paymentOptions: { gap: 8, marginTop: 4 },
  payOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F5EDE4",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "transparent",
  },
  payOptionActive: {
    borderColor: "#D9A51C",
    backgroundColor: "rgba(217, 165, 28, 0.1)",
  },
  payOptionText: { fontSize: 12, fontWeight: "700", color: "#2B1A15" },
  billRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  billLabel: { fontSize: 11, color: "#806D63" },
  billValue: { fontSize: 11, fontWeight: "700", color: "#2B1A15" },
  minOrderHint: {
    fontSize: 11,
    color: "#D9362B",
    fontWeight: "700",
    marginTop: 4,
    marginBottom: 4,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E9DED5",
    paddingTop: 8,
    marginTop: 4,
  },
  totalLabel: { fontSize: 14, fontWeight: "900", color: "#2B1A15" },
  totalValue: { fontSize: 15, fontWeight: "900", color: "#3A2018" },
  tipNote: { fontSize: 10, color: "#806D63", marginTop: 6 },
  securityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 6,
  },
  securityText: { fontSize: 11, color: "#806D63" },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E9DED5",
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: 85,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bottomTotalLabel: { fontSize: 10, color: "#806D63", fontWeight: "600" },
  bottomTotalValue: { fontSize: 17, fontWeight: "900", color: "#3A2018" },
  placeOrderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#3A2018",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
    minWidth: 140,
    justifyContent: "center",
  },
  placeOrderBtnDisabled: { backgroundColor: "#806D63" },
  placeOrderBtnText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
  emptyContainer: {
    flex: 1,
    backgroundColor: "#FFFCF7",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyCard: { alignItems: "center", maxWidth: 320 },
  emptyIconBg: {
    width: 80,
    height: 80,
    borderRadius: 28,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#3A2018",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 12,
    color: "#806D63",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 20,
  },
  exploreBtn: {
    backgroundColor: "#3A2018",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 16,
  },
  exploreBtnText: { color: "#FFFFFF", fontWeight: "900", fontSize: 13 },
});
