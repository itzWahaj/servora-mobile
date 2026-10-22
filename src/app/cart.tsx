import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  StyleSheet,
  TextInput,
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
  Sparkles,
} from "lucide-react-native";
import { useCartStore } from "@/stores/useCartStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useOrderStore } from "@/stores/useOrderStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { StoreStatusBanner } from "@/components/StoreStatusBanner";
import { PaymentMethod } from "@/types";

export default function CartScreen() {
  const router = useRouter();
  const {
    items,
    removeItem,
    updateQuantity,
    clearCart,
    getSubtotal,
    getDeliveryFee,
    getTax,
    getTotal,
  } = useCartStore();

  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const placeOrder = useOrderStore((s) => s.placeOrder);
  const isAcceptingOrders = useRestaurantStore((s) => s.isAcceptingOrders);
  const fetchStoreStatus = useRestaurantStore((s) => s.fetchStatus);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("jazzcash");
  const [voucherCode, setVoucherCode] = useState("");
  const [isDiscountApplied, setIsDiscountApplied] = useState(false);
  const [isOrdering, setIsOrdering] = useState(false);

  const subtotal = getSubtotal();
  const deliveryFee = getDeliveryFee();
  const tax = getTax();
  const discount = isDiscountApplied ? Math.round(subtotal * 0.2) : 0;
  const grandTotal = Math.max(0, subtotal + deliveryFee + tax - discount);

  const handleApplyVoucher = () => {
    if (!voucherCode.trim()) return;
    alert("No active voucher matches that code.");
    setIsDiscountApplied(false);
  };

  const handlePlaceOrder = async () => {
    if (items.length === 0) return;
    await fetchStoreStatus({ force: true });
    const open = useRestaurantStore.getState().isAcceptingOrders;
    if (open !== true) {
      alert("Orders are paused — the store is closed right now.");
      return;
    }
    if (!selectedAddress) {
      alert("Add a delivery address in Profile before placing an order.");
      return;
    }
    setIsOrdering(true);

    setTimeout(() => {
      placeOrder(
        items,
        subtotal,
        deliveryFee,
        tax,
        grandTotal,
        selectedAddress,
        paymentMethod
      );
      clearCart();
      setIsOrdering(false);
      router.push("/orders");
    }, 600);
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

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      {/* Top Header */}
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
        {/* Delivery Address Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderLeft}>
              <MapPin size={16} color="#3A2018" />
              <Text style={styles.cardTitle}>Delivery Address</Text>
            </View>
            <Text style={styles.editLink}>Change</Text>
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
              No delivery address yet — add one in Profile.
            </Text>
          )}
          <Text style={styles.deliveryEstimate}>
            Estimated arrival: 25 - 35 minutes
          </Text>
        </View>

        {/* Cart Items List */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your Order ({items.length} items)</Text>

          <View style={styles.itemsList}>
            {items.map((item) => (
              <View key={item.cart_id} style={styles.cartItemRow}>
                <Image
                  source={{ uri: item.menu_item.image_url }}
                  style={styles.cartItemImg}
                />
                <View style={styles.cartItemInfo}>
                  <Text style={styles.cartItemName}>{item.menu_item.name}</Text>

                  {item.selected_modifiers && item.selected_modifiers.length > 0 && (
                    <Text style={styles.cartItemModifiers}>
                      + {item.selected_modifiers.map((m) => m.modifier_name).join(", ")}
                    </Text>
                  )}

                  {item.notes && (
                    <Text style={styles.cartItemNotes}>&quot;{item.notes}&quot;</Text>
                  )}

                  <Text style={styles.cartItemPrice}>
                    Rs. {item.item_total}
                  </Text>
                </View>

                {/* Quantity adjuster */}
                <View style={styles.qtyControl}>
                  <Pressable
                    style={styles.qtyBtn}
                    onPress={() => updateQuantity(item.cart_id, item.quantity - 1)}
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
                    onPress={() => updateQuantity(item.cart_id, item.quantity + 1)}
                  >
                    <Plus size={13} color="#3A2018" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Voucher Promo Box */}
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
            <Pressable
              style={styles.applyBtn}
              onPress={handleApplyVoucher}
            >
              <Text style={styles.applyBtnText}>Apply</Text>
            </Pressable>
          </View>
          {isDiscountApplied && (
            <View style={styles.discountAlert}>
              <Sparkles size={12} color="#4D8A35" />
              <Text style={styles.discountAlertText}>
                Promo applied.
              </Text>
            </View>
          )}
        </View>

        {/* Payment Methods */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payment Method</Text>

          <View style={styles.paymentOptions}>
            <Pressable
              style={[
                styles.payOption,
                paymentMethod === "jazzcash" && styles.payOptionActive,
              ]}
              onPress={() => setPaymentMethod("jazzcash")}
            >
              <Smartphone size={16} color="#3A2018" />
              <Text style={styles.payOptionText}>JazzCash Mobile</Text>
            </Pressable>

            <Pressable
              style={[
                styles.payOption,
                paymentMethod === "easypaisa" && styles.payOptionActive,
              ]}
              onPress={() => setPaymentMethod("easypaisa")}
            >
              <Smartphone size={16} color="#4D8A35" />
              <Text style={styles.payOptionText}>EasyPaisa Wallet</Text>
            </Pressable>

            <Pressable
              style={[
                styles.payOption,
                paymentMethod === "cod" && styles.payOptionActive,
              ]}
              onPress={() => setPaymentMethod("cod")}
            >
              <Banknote size={16} color="#3A2018" />
              <Text style={styles.payOptionText}>Cash on Delivery</Text>
            </Pressable>

            <Pressable
              style={[
                styles.payOption,
                paymentMethod === "stripe" && styles.payOptionActive,
              ]}
              onPress={() => setPaymentMethod("stripe")}
            >
              <CreditCard size={16} color="#3A2018" />
              <Text style={styles.payOptionText}>Debit / Credit Card</Text>
            </Pressable>
          </View>
        </View>

        {/* Price Breakdown Summary */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill Breakdown</Text>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Subtotal</Text>
            <Text style={styles.billValue}>Rs. {subtotal}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Standard Delivery</Text>
            <Text style={styles.billValue}>Rs. {deliveryFee}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Sindh Sales Tax (13%)</Text>
            <Text style={styles.billValue}>Rs. {tax}</Text>
          </View>

          {discount > 0 && (
            <View style={styles.billRow}>
              <Text style={styles.discountLabel}>Special Voucher (20%)</Text>
              <Text style={styles.discountValue}>-Rs. {discount}</Text>
            </View>
          )}

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Payable</Text>
            <Text style={styles.totalValue}>Rs. {grandTotal}</Text>
          </View>
        </View>

        <View style={styles.securityRow}>
          <ShieldCheck size={14} color="#4D8A35" />
          <Text style={styles.securityText}>
            Guaranteed safe checkout & live rider tracking
          </Text>
        </View>
      </ScrollView>

      {/* Place Order CTA Bottom Bar */}
      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.bottomTotalLabel}>Total Amount</Text>
          <Text style={styles.bottomTotalValue}>Rs. {grandTotal}</Text>
        </View>

        <Pressable
          style={[
            styles.placeOrderBtn,
            storeClosed && styles.placeOrderBtnDisabled,
          ]}
          onPress={handlePlaceOrder}
          disabled={isOrdering || storeClosed}
        >
          <Text style={styles.placeOrderBtnText}>
            {storeClosed
              ? "Store Closed"
              : isOrdering
                ? "Placing Order..."
                : "Place Order Now"}
          </Text>
          {!storeClosed && (
            <ChevronRight size={18} color="#FFFFFF" strokeWidth={3} />
          )}
        </Pressable>
      </View>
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#3A2018",
  },
  clearText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#D9362B",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 120,
    gap: 14,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 22,
    padding: 14,
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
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
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
    marginBottom: 8,
  },
  editLink: {
    fontSize: 11,
    fontWeight: "700",
    color: "#D9A51C",
  },
  addressLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#2B1A15",
  },
  addressDetail: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 2,
  },
  deliveryEstimate: {
    fontSize: 11,
    color: "#D9A51C",
    fontWeight: "700",
    marginTop: 6,
  },
  itemsList: {
    gap: 12,
    marginTop: 6,
  },
  cartItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  cartItemImg: {
    width: 56,
    height: 56,
    borderRadius: 14,
  },
  cartItemInfo: {
    flex: 1,
  },
  cartItemName: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
  },
  cartItemModifiers: {
    fontSize: 10,
    color: "#806D63",
    marginTop: 2,
  },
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
  qtyNumber: {
    fontSize: 12,
    fontWeight: "800",
    color: "#2B1A15",
  },
  voucherRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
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
  applyBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 12,
  },
  discountAlert: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  discountAlertText: {
    color: "#4D8A35",
    fontSize: 11,
    fontWeight: "700",
  },
  paymentOptions: {
    gap: 8,
    marginTop: 4,
  },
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
  payOptionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2B1A15",
  },
  billRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  billLabel: {
    fontSize: 11,
    color: "#806D63",
  },
  billValue: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2B1A15",
  },
  discountLabel: {
    fontSize: 11,
    color: "#4D8A35",
    fontWeight: "700",
  },
  discountValue: {
    fontSize: 11,
    color: "#4D8A35",
    fontWeight: "800",
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E9DED5",
    paddingTop: 8,
    marginTop: 4,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: "900",
    color: "#2B1A15",
  },
  totalValue: {
    fontSize: 15,
    fontWeight: "900",
    color: "#3A2018",
  },
  securityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 6,
  },
  securityText: {
    fontSize: 11,
    color: "#806D63",
  },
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
  bottomTotalLabel: {
    fontSize: 10,
    color: "#806D63",
    fontWeight: "600",
  },
  bottomTotalValue: {
    fontSize: 17,
    fontWeight: "900",
    color: "#3A2018",
  },
  placeOrderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#3A2018",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
  },
  placeOrderBtnDisabled: {
    backgroundColor: "#806D63",
    shadowOpacity: 0,
  },
  placeOrderBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 13,
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: "#FFFCF7",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyCard: {
    alignItems: "center",
    maxWidth: 320,
  },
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
  exploreBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 13,
  },
});
