import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Image,
  StyleSheet,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Modal,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Trash2,
  Plus,
  Minus,
  MapPin,
  Banknote,
  Smartphone,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  ShoppingBag,
  Bike,
  Store,
  Sparkles,
  MessageSquare,
  Navigation,
  X,
} from "lucide-react-native";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { useCartStore } from "@/stores/useCartStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useOrderStore } from "@/stores/useOrderStore";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { useOfflineOrderQueue } from "@/stores/useOfflineOrderQueue";
import { useOrdersFocusStore } from "@/stores/useOrdersFocusStore";
import { errorMessage, showAlert, showConfirm } from "@/stores/useAlertStore";
import { formatGeocodedAddress } from "@/lib/formatGeocodedAddress";
import {
  fetchMe,
  PaymentInitiateError,
  validateVoucher,
} from "@/lib/api";
import NetInfo from "@react-native-community/netinfo";
import { LiveVoucherBanner } from "@/components/LiveVoucherBanner";
import { useMenuStore } from "@/stores/useMenuStore";
import { usePrefsStore } from "@/stores/usePrefsStore";
import { StoreStatusBanner } from "@/components/StoreStatusBanner";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenTransition } from "@/components/ScreenTransition";
import { ItemCustomizeModal } from "@/components/ItemCustomizeModal";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { resolveMenuImageUrl } from "@/lib/menuImages";
import { cityFromAddress } from "@/lib/restaurantDisplay";
import { PhoneEditModal } from "@/components/PhoneEditModal";
import {
  CartItem,
  CartItemModifier,
  MenuItem,
  PaymentMethod,
} from "@/types";

function isTransferMethod(method: PaymentMethod): boolean {
  return method === "jazzcash_transfer" || method === "easypaisa_transfer";
}

function paymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case "cod":
      return "Cash on Delivery";
    case "jazzcash":
      return "JazzCash Mobile";
    case "easypaisa":
      return "EasyPaisa";
    case "jazzcash_transfer":
      return "JazzCash Transfer";
    case "easypaisa_transfer":
      return "EasyPaisa Transfer";
    default:
      return method;
  }
}

const TIP_PRESETS = [0, 50, 100, 150];

type CheckoutStep = "cart" | "delivery" | "payment" | "review";

const STEPS: { id: CheckoutStep; label: string }[] = [
  { id: "cart", label: "Cart" },
  { id: "delivery", label: "Delivery" },
  { id: "payment", label: "Pay" },
  { id: "review", label: "Place" },
];

const PAYMENT_OPTIONS: {
  id: PaymentMethod;
  label: string;
  hint: string;
  Icon: typeof Banknote;
}[] = [
  {
    id: "cod",
    label: "Cash on Delivery",
    hint: "Pay the rider when your order arrives",
    Icon: Banknote,
  },
  {
    id: "jazzcash",
    label: "JazzCash Mobile",
    hint: "Pay via JazzCash wallet / mobile account",
    Icon: Smartphone,
  },
  {
    id: "easypaisa",
    label: "EasyPaisa",
    hint: "Pay via EasyPaisa mobile account",
    Icon: Smartphone,
  },
  {
    id: "jazzcash_transfer",
    label: "JazzCash Transfer",
    hint: "Send to the restaurant’s JazzCash number",
    Icon: Smartphone,
  },
  {
    id: "easypaisa_transfer",
    label: "EasyPaisa Transfer",
    hint: "Send to the restaurant’s EasyPaisa number",
    Icon: Smartphone,
  },
];

/** Clearance so checkout CTA clears the right tab rail */
const TAB_RAIL_CLEARANCE = 0;

export default function CartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const tabClearance = Math.max(insets.bottom, 12);
  const {
    items,
    updateQuantity,
    updateItem,
    clearCart,
    addItem,
    getSubtotal,
    getDeliveryFee,
    getTax,
    getTaxRate,
    getTip,
    getPayableTotal,
    getMinOrderAmount,
    meetsMinOrder,
    getRewardPointsReserved,
  } = useCartStore();

  const rewardPointsReserved = getRewardPointsReserved();
  const customer = useAuthStore((s) => s.customer);
  const loyaltyPoints = customer?.loyalty_points ?? 0;
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const addresses = useAuthStore((s) => s.addresses);
  const setSelectedAddress = useAuthStore((s) => s.setSelectedAddress);
  const addAddress = useAuthStore((s) => s.addAddress);
  const placeOrder = useOrderStore((s) => s.placeOrder);
  const enqueueOfflineOrder = useOfflineOrderQueue((s) => s.enqueue);
  const isPlacing = useOrderStore((s) => s.isPlacing);
  const isAcceptingOrders = useRestaurantStore((s) => s.isAcceptingOrders);
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const paymentMethods = useRestaurantStore((s) => s.paymentMethods);
  const paymentMethodDetails = useRestaurantStore(
    (s) => s.paymentMethodDetails
  );
  const fetchStoreStatus = useRestaurantStore((s) => s.fetchStatus);
  const categories = useMenuStore((s) => s.categories);
  const menuItems = useMenuStore((s) => s.menuItems);
  const fetchMenu = useMenuStore((s) => s.fetchMenu);
  const refreshAddresses = useAuthStore((s) => s.refreshAddresses);

  const onPullRefresh = useCallback(async () => {
    await Promise.all([
      fetchStoreStatus({ force: true }),
      fetchMenu({ force: true }),
      refreshAddresses(),
    ]);
  }, [fetchMenu, fetchStoreStatus, refreshAddresses]);
  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  const orderType = usePrefsStore((s) => s.orderType);
  const setOrderType = usePrefsStore((s) => s.setOrderType);
  const riderTip = usePrefsStore((s) => s.riderTip);
  const setRiderTip = usePrefsStore((s) => s.setRiderTip);
  const kitchenNotes = usePrefsStore((s) => s.kitchenNotes);
  const setKitchenNotes = usePrefsStore((s) => s.setKitchenNotes);

  const [step, setStep] = useState<CheckoutStep>("cart");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [transferReference, setTransferReference] = useState("");
  const [proofImageUri, setProofImageUri] = useState<string | null>(null);
  useEffect(() => {
    if (!paymentMethods.includes(paymentMethod)) {
      setPaymentMethod(paymentMethods[0] || "cod");
    }
  }, [paymentMethods, paymentMethod]);
  useEffect(() => {
    if (!isTransferMethod(paymentMethod)) {
      setTransferReference("");
      setProofImageUri(null);
    }
  }, [paymentMethod]);
  const [voucherCode, setVoucherCode] = useState("");
  const [orderExpanded, setOrderExpanded] = useState(true);
  const [guestStreet, setGuestStreet] = useState("");
  const [guestCity, setGuestCity] = useState("");
  const [guestLat, setGuestLat] = useState<number | null>(null);
  const [guestLng, setGuestLng] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationApproximate, setLocationApproximate] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [editingCartId, setEditingCartId] = useState<string | null>(null);
  const [editInitial, setEditInitial] = useState<{
    modifiers: CartItemModifier[];
    quantity: number;
    notes: string;
  } | null>(null);
  const [phoneModal, setPhoneModal] = useState(false);
  const [placeAfterPhone, setPlaceAfterPhone] = useState(false);

  const accountPhone = (customer?.phone || "").trim();
  const hasAccountPhone = Boolean(accountPhone);

  const openPhoneGate = (thenPlace: boolean) => {
    setPlaceAfterPhone(thenPlace);
    setPhoneModal(true);
  };

  const resolveFullItem = (item: MenuItem): MenuItem => {
    const fromStore = menuItems.find((m) => m.id === item.id);
    if (!fromStore) return item;
    return {
      ...fromStore,
      ...item,
      modifiers: fromStore.modifiers?.length
        ? fromStore.modifiers
        : item.modifiers,
    };
  };

  const openEditCartItem = (cartItem: CartItem) => {
    setEditingCartId(cartItem.cart_id);
    setEditInitial({
      modifiers: cartItem.selected_modifiers,
      quantity: cartItem.quantity,
      notes: cartItem.notes ?? "",
    });
    setCustomizingItem(resolveFullItem(cartItem.menu_item));
  };

  const openUpsellItem = (item: MenuItem) => {
    setEditingCartId(null);
    setEditInitial(null);
    setCustomizingItem(resolveFullItem(item));
  };

  const closeCustomize = () => {
    setCustomizingItem(null);
    setEditingCartId(null);
    setEditInitial(null);
  };

  const handleCustomizeSave = (
    item: MenuItem,
    modifiers: CartItemModifier[],
    quantity: number,
    notes: string
  ) => {
    if (editingCartId) {
      updateItem(editingCartId, item, modifiers, quantity, notes);
    } else {
      addItem(item, modifiers, quantity, notes);
    }
    closeCustomize();
  };

  useEffect(() => {
    void fetchStoreStatus();
  }, [fetchStoreStatus]);

  useEffect(() => {
    if (items.length === 0) setStep("cart");
  }, [items.length]);

  const subtotal = getSubtotal();
  const deliveryFee = getDeliveryFee();
  const tax = getTax();
  const taxPct = Math.round(getTaxRate() * 100);
  const tip = getTip();
  const minOrder = getMinOrderAmount();
  const belowMin = !meetsMinOrder();
  const etaMins = restaurant?.estimated_delivery_minutes ?? 30;
  const defaultCity = cityFromAddress(restaurant?.address);

  useEffect(() => {
    if (!guestCity && defaultCity) setGuestCity(defaultCity);
  }, [defaultCity, guestCity]);
  const stepIndex = STEPS.findIndex((s) => s.id === step);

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

  const [voucherBusy, setVoucherBusy] = useState(false);
  const [voucherDiscount, setVoucherDiscount] = useState(0);
  const [appliedVoucherCode, setAppliedVoucherCode] = useState("");

  const clearVoucher = useCallback(() => {
    setVoucherDiscount(0);
    setAppliedVoucherCode("");
  }, []);

  const cartFingerprint = items
    .map((i) => `${i.cart_id}:${i.quantity}:${i.item_total}`)
    .join("|");
  const cartFingerprintRef = useRef(cartFingerprint);

  // Cart contents changed — drop stale discount; user can re-apply.
  useEffect(() => {
    if (cartFingerprintRef.current === cartFingerprint) return;
    cartFingerprintRef.current = cartFingerprint;
    clearVoucher();
  }, [cartFingerprint, clearVoucher]);

  const grandTotal = Math.max(0, getPayableTotal() - voucherDiscount);
  const hasActiveVoucher =
    voucherDiscount > 0 && appliedVoucherCode.trim().length > 0;

  const handleApplyVoucher = async (codeOverride?: string) => {
    const code = (codeOverride ?? voucherCode).trim().toUpperCase();
    if (!code || voucherBusy) return;
    setVoucherCode(code);
    setVoucherBusy(true);
    try {
      const cartSubtotal = items.reduce((s, i) => s + i.item_total, 0);
      const result = await validateVoucher({
        code,
        subtotal: cartSubtotal,
      });
      if (!result || result.discount_amount <= 0) {
        clearVoucher();
        showAlert(
          result?.message ||
            "No active voucher matches that code for this restaurant.",
          "Voucher"
        );
        return;
      }
      // One voucher at a time — new apply replaces any previous code.
      setAppliedVoucherCode(code);
      setVoucherDiscount(result.discount_amount);
      const replaced =
        appliedVoucherCode &&
        appliedVoucherCode.toUpperCase() !== code.toUpperCase();
      showAlert(
        result.message ||
          (replaced
            ? `Replaced with ${code} — Rs. ${result.discount_amount} off.`
            : `Voucher applied — Rs. ${result.discount_amount} off.`),
        "Voucher"
      );
    } catch (e) {
      clearVoucher();
      const msg = errorMessage(e, "");
      if (/not found|404|no such/i.test(msg)) {
        showAlert(
          "This restaurant hasn’t enabled promo codes yet.",
          "Voucher"
        );
      } else {
        showAlert(msg || "Could not validate that code.", "Voucher");
      }
    } finally {
      setVoucherBusy(false);
    }
  };

  const newAddressValid = () =>
    guestStreet.trim().length >= 5 && guestCity.trim().length >= 2;

  const canContinueFromDelivery = () => {
    if (orderType !== "delivery") return true;
    if (selectedAddress && !showAddressForm) return true;
    return newAddressValid();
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
      // Backend DecimalField(max_digits=9, decimal_places=6)
      const latitude = Math.round(pos.coords.latitude * 1e6) / 1e6;
      const longitude = Math.round(pos.coords.longitude * 1e6) / 1e6;
      setGuestLat(latitude);
      setGuestLng(longitude);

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
        setGuestStreet(formatted.street);
        setGuestCity(formatted.city);
        setLocationApproximate(formatted.approximate);
      } else {
        setGuestStreet(`Near ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        setLocationApproximate(true);
      }
      setShowAddressForm(true);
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

  const goNext = async () => {
    if (step === "cart") {
      if (belowMin) {
        showAlert(
          `Minimum order is Rs. ${minOrder}. Add a few more items.`,
          "Minimum order"
        );
        return;
      }
      setStep("delivery");
      return;
    }
    if (step === "delivery") {
      if (orderType === "delivery") {
        if (selectedAddress && !showAddressForm) {
          setStep("payment");
          return;
        }
        if (!newAddressValid()) {
          showAlert(
            "Enter a street address and city to continue.",
            "Delivery details"
          );
          setShowAddressForm(true);
          return;
        }
        try {
          await addAddress({
            label: "Other",
            address_line_1: guestStreet.trim(),
            city: guestCity.trim() || defaultCity || "City",
            latitude: guestLat,
            longitude: guestLng,
          });
          setShowAddressForm(false);
        } catch (e) {
          showAlert(errorMessage(e, "Could not save address"), "Address");
          return;
        }
      }
      setStep("payment");
      return;
    }
    if (step === "payment") {
      // Phone is required before review / place — Google accounts often lack one.
      if (!hasAccountPhone) {
        openPhoneGate(false);
        return;
      }
      setStep("review");
      setOrderExpanded(false);
    }
  };

  const goBack = () => {
    if (step === "delivery") setStep("cart");
    else if (step === "payment") setStep("delivery");
    else if (step === "review") setStep("payment");
  };

  const handlePhoneVerified = async () => {
    const shouldPlace = placeAfterPhone;
    setPlaceAfterPhone(false);
    if (shouldPlace) {
      await handlePlaceOrder();
    } else if (step === "payment") {
      setStep("review");
      setOrderExpanded(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (items.length === 0) return;
    // Hard gate — never place without a phone on the account.
    const phoneNow = (
      useAuthStore.getState().customer?.phone || ""
    ).trim();
    if (!phoneNow) {
      openPhoneGate(true);
      return;
    }
    await fetchStoreStatus({ force: true });
    if (useRestaurantStore.getState().isAcceptingOrders !== true) {
      showAlert(
        "Orders are paused — the store is closed right now.",
        "Store closed"
      );
      return;
    }
    if (rewardPointsReserved > 0 && loyaltyPoints < rewardPointsReserved) {
      showAlert(
        `You need ${rewardPointsReserved} points for the rewards in your cart, but you have ${loyaltyPoints}. Remove a reward or earn a few more points.`,
        "Not enough points"
      );
      setStep("cart");
      return;
    }
    if (belowMin) {
      showAlert(
        `Minimum order is Rs. ${minOrder}. Add a few more items.`,
        "Minimum order"
      );
      setStep("cart");
      return;
    }

    try {
      let address = selectedAddress;
      if (orderType === "delivery") {
        if ((!address || showAddressForm) && newAddressValid()) {
          address = await addAddress({
            label: "Other",
            address_line_1: guestStreet.trim(),
            city: guestCity.trim() || defaultCity || "City",
            latitude: guestLat,
            longitude: guestLng,
          });
        }
        if (!address?.id) {
          showAlert(
            "Add a delivery address to place your order.",
            "Delivery address"
          );
          setStep("delivery");
          setShowAddressForm(true);
          return;
        }
      }

      const net = await NetInfo.fetch();
      const online =
        net.isConnected === true && net.isInternetReachable !== false;
      if (!online) {
        await enqueueOfflineOrder({
          items,
          address,
          paymentMethod,
          orderType,
          specialInstructions: kitchenNotes.trim(),
          tipAmount: tip,
          voucherCode: hasActiveVoucher
            ? appliedVoucherCode.trim()
            : undefined,
          transferReference: isTransferMethod(paymentMethod)
            ? transferReference.trim()
            : undefined,
          proofImageUri: isTransferMethod(paymentMethod) ? proofImageUri : null,
        });
        clearCart();
        showAlert(
          "You’re offline — we saved this order and will send it when you’re back online.",
          "Queued"
        );
        return;
      }

      const order = await placeOrder({
        items,
        address,
        paymentMethod,
        orderType,
        specialInstructions: kitchenNotes.trim(),
        tipAmount: tip,
        voucherCode: hasActiveVoucher
          ? appliedVoucherCode.trim()
          : undefined,
        transferReference: isTransferMethod(paymentMethod)
          ? transferReference.trim()
          : undefined,
        proofImageUri: isTransferMethod(paymentMethod) ? proofImageUri : null,
      });
      clearCart();
      useOrdersFocusStore.getState().setFocusOrderId(order.id);
      // Points were deducted on the server when the order was created.
      try {
        const me = await fetchMe();
        useAuthStore.setState({ customer: me });
      } catch {
        /* balance will refresh on next hydrate */
      }
      const redirect = useOrderStore.getState().lastPaymentRedirectUrl;
      if (redirect) {
        useOrderStore.getState().clearPaymentRedirect();
        const opened = await Linking.openURL(redirect).then(
          () => true,
          () => false
        );
        if (!opened) {
          showAlert(
            "Order placed. Open your JazzCash/EasyPaisa app to finish payment if prompted.",
            "Complete payment"
          );
        }
      }
      router.push("/orders");
    } catch (e) {
      if (e instanceof PaymentInitiateError) {
        // Kitchen has the order; don't leave items in cart or hide the failure
        clearCart();
        useOrdersFocusStore.getState().setFocusOrderId(e.orderId);
        showConfirm({
          title: "Order placed — payment pending",
          message:
            "Your order reached the kitchen, but the wallet payment didn’t start. Open the order to retry payment, or pay in-store / contact the restaurant.",
          confirmLabel: "View order",
          cancelLabel: "Later",
          onConfirm: () => {
            router.push("/orders");
          },
        });
        return;
      }
      const msg = errorMessage(e, "Could not place order");
      const looksOffline =
        /network|offline|failed to fetch|timeout|internet/i.test(msg);
      if (looksOffline) {
        try {
          await enqueueOfflineOrder({
            items,
            address: selectedAddress,
            paymentMethod,
            orderType,
            specialInstructions: kitchenNotes.trim(),
            tipAmount: tip,
            voucherCode: hasActiveVoucher
              ? appliedVoucherCode.trim()
              : undefined,
            transferReference: isTransferMethod(paymentMethod)
              ? transferReference.trim()
              : undefined,
            proofImageUri: isTransferMethod(paymentMethod)
              ? proofImageUri
              : null,
          });
          clearCart();
          showAlert(
            "Couldn’t reach the server — order saved offline and will retry when you’re back.",
            "Queued"
          );
          return;
        } catch {
          /* fall through */
        }
      }
      showAlert(msg, "Order failed");
    }
  };

  if (items.length === 0) {
    return (
      <SafeAreaView style={styles.emptyContainer} edges={["top"]}>
        <ScreenTransition route="/cart">
        <ScreenHeader
          title="Your Cart"
          subtitle="Add something delicious"
          showBack
        />
        <ScrollView
          contentContainerStyle={styles.emptyScroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl {...refreshControlProps} />}
        >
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
        </ScrollView>
        </ScreenTransition>
      </SafeAreaView>
    );
  }

  const storeClosed = isAcceptingOrders === false;
  const placeDisabled = isPlacing || storeClosed || belowMin;

  const renderBillBreakdown = () => (
    <View style={styles.billCard}>
      <View style={styles.billCardHeader}>
        <Text style={styles.billCardTitle}>Bill Breakdown</Text>
        <Text style={styles.billCardBadge}>{items.length} items</Text>
      </View>

      <View style={styles.billBody}>
        <View style={styles.billRow}>
          <Text style={styles.billLabel}>Subtotal</Text>
          <Text style={styles.billValue}>Rs. {subtotal}</Text>
        </View>
        {hasActiveVoucher ? (
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>
              Voucher ({appliedVoucherCode.toUpperCase()})
            </Text>
            <Text style={styles.billValueFree}>
              −Rs. {voucherDiscount}
            </Text>
          </View>
        ) : null}
        {rewardPointsReserved > 0 ? (
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Reward points</Text>
            <Text style={styles.billValueFree}>
              −{rewardPointsReserved} pts on place
            </Text>
          </View>
        ) : null}
        <View style={styles.billRow}>
          <Text style={styles.billLabel}>
            {orderType === "pickup" ? "Pickup fee" : "Delivery fee"}
          </Text>
          <Text
            style={[
              styles.billValue,
              deliveryFee === 0 && styles.billValueFree,
            ]}
          >
            {deliveryFee === 0 ? "Free" : `Rs. ${deliveryFee}`}
          </Text>
        </View>
        <View style={styles.billRow}>
          <Text style={styles.billLabel}>Sales tax ({taxPct}%)</Text>
          <Text style={styles.billValue}>Rs. {tax}</Text>
        </View>
        {tip > 0 ? (
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Rider tip</Text>
            <Text style={styles.billValue}>Rs. {tip}</Text>
          </View>
        ) : null}
      </View>

      {belowMin ? (
        <Text style={styles.minOrderHint}>
          Minimum order Rs. {minOrder} (Rs. {minOrder - subtotal} more needed)
        </Text>
      ) : null}

      <View style={styles.totalRow}>
        <View>
          <Text style={styles.totalLabel}>Total Payable</Text>
          <Text style={styles.totalHint}>Incl. tax & fees</Text>
        </View>
        <Text style={styles.totalValue}>Rs. {grandTotal}</Text>
      </View>
    </View>
  );

  const renderOrderEditor = (compact = false) => (
    <View style={styles.itemsList}>
      {items.map((item) => {
        const isReward = item.loyalty_reward_id != null;
        return (
          <View key={item.cart_id} style={styles.cartItemRow}>
            <Pressable
              style={styles.cartItemMain}
              onPress={() => {
                if (!isReward) openEditCartItem(item);
              }}
              disabled={isReward}
            >
              <Image
                source={{
                  uri: resolveMenuImageUrl(item.menu_item, categories),
                }}
                style={[
                  styles.cartItemImg,
                  compact && styles.cartItemImgCompact,
                ]}
              />
              <View style={styles.cartItemInfo}>
                <Text style={styles.cartItemName}>{item.menu_item.name}</Text>
                {isReward ? (
                  <Text style={styles.cartItemReward}>
                    Reward · {item.loyalty_points_cost ?? 0} pts at checkout
                  </Text>
                ) : null}
                {!isReward && item.selected_modifiers.length > 0 && (
                  <Text style={styles.cartItemModifiers}>
                    +{" "}
                    {item.selected_modifiers
                      .map((m) => m.modifier_name)
                      .join(", ")}
                  </Text>
                )}
                {!isReward && item.notes ? (
                  <Text style={styles.cartItemNotes}>
                    &quot;{item.notes}&quot;
                  </Text>
                ) : null}
                {!isReward ? (
                  <Text style={styles.cartItemEditHint}>
                    Tap to edit options
                  </Text>
                ) : null}
                <Text
                  style={[
                    styles.cartItemPrice,
                    isReward && styles.cartItemPriceFree,
                  ]}
                >
                  {isReward ? "Free" : `Rs. ${item.item_total}`}
                </Text>
              </View>
            </Pressable>
            <View style={styles.qtyControl}>
              <Pressable
                style={styles.qtyBtn}
                onPress={() => updateQuantity(item.cart_id, item.quantity - 1)}
              >
                {item.quantity === 1 || isReward ? (
                  <Trash2 size={13} color="#D9362B" />
                ) : (
                  <Minus size={13} color="#3A2018" />
                )}
              </Pressable>
              <Text style={styles.qtyNumber}>{item.quantity}</Text>
              {!isReward ? (
                <Pressable
                  style={styles.qtyBtn}
                  onPress={() =>
                    updateQuantity(item.cart_id, item.quantity + 1)
                  }
                >
                  <Plus size={13} color="#3A2018" />
                </Pressable>
              ) : (
                <View style={[styles.qtyBtn, { opacity: 0 }]} />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenTransition route="/cart">
      <ScreenHeader
        title={
          step === "cart"
            ? "Your Cart"
            : step === "delivery"
              ? "Delivery"
              : step === "payment"
                ? "Payment"
                : "Review"
        }
        subtitle={`Step ${stepIndex + 1} of ${STEPS.length}`}
        showBack
        left={
          step !== "cart" ? (
            <Pressable style={styles.backBtn} onPress={goBack} hitSlop={8}>
              <ChevronLeft size={20} color="#3A2018" />
            </Pressable>
          ) : undefined
        }
        right={
          step === "cart" ? (
            <Pressable onPress={clearCart} style={styles.clearBtn}>
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          ) : undefined
        }
      />

      {/* Step progress */}
      <View style={styles.stepper}>
        {STEPS.map((s, i) => {
          const active = i === stepIndex;
          const done = i < stepIndex;
          return (
            <React.Fragment key={s.id}>
              {i > 0 ? (
                <View
                  style={[styles.stepLine, (done || active) && styles.stepLineOn]}
                />
              ) : null}
              <Pressable
                style={styles.stepItem}
                onPress={() => {
                  if (i <= stepIndex) setStep(s.id);
                }}
              >
                <View
                  style={[
                    styles.stepDot,
                    done && styles.stepDotDone,
                    active && styles.stepDotActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.stepDotText,
                      (done || active) && styles.stepDotTextOn,
                    ]}
                  >
                    {done ? "✓" : i + 1}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    (done || active) && styles.stepLabelOn,
                  ]}
                >
                  {s.label}
                </Text>
              </Pressable>
            </React.Fragment>
          );
        })}
      </View>

      <StoreStatusBanner />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl {...refreshControlProps} />}
      >
        {/* ── STEP: CART ── */}
        {step === "cart" && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                Your Order ({items.length} items)
              </Text>
              {renderOrderEditor()}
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
                      onPress={() => openUpsellItem(item)}
                    >
                      <Image
                        source={{
                          uri: resolveMenuImageUrl(item, categories),
                        }}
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

            {renderBillBreakdown()}
          </>
        )}

        {/* ── STEP: DELIVERY ── */}
        {step === "delivery" && (
          <>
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
                  {selectedAddress && !showAddressForm ? (
                    <Pressable onPress={() => setShowAddressForm(true)}>
                      <Text style={styles.editLink}>Change</Text>
                    </Pressable>
                  ) : null}
                </View>

                {selectedAddress && !showAddressForm ? (
                  <>
                    <Text style={styles.addressLabel}>
                      {selectedAddress.label}
                    </Text>
                    <Text style={styles.addressDetail}>
                      {selectedAddress.address_line_1}, {selectedAddress.city}
                    </Text>
                    {addresses.length > 1 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.savedAddrRow}
                      >
                        {addresses.map((addr) => (
                          <Pressable
                            key={addr.id}
                            style={[
                              styles.savedAddrChip,
                              selectedAddress?.id === addr.id &&
                                styles.savedAddrChipActive,
                            ]}
                            onPress={() => setSelectedAddress(addr)}
                          >
                            <Text
                              style={[
                                styles.savedAddrChipText,
                                selectedAddress?.id === addr.id &&
                                  styles.savedAddrChipTextActive,
                              ]}
                            >
                              {addr.label}
                            </Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Text style={styles.sectionHint}>
                      Enter where we should deliver this order.
                    </Text>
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
                    <TextInput
                      placeholder="Street address / landmark"
                      placeholderTextColor="#806D63"
                      value={guestStreet}
                      onChangeText={(t) => {
                        setGuestStreet(t);
                        setLocationApproximate(false);
                      }}
                      style={styles.addrInput}
                      multiline
                    />
                    <TextInput
                      placeholder="City"
                      placeholderTextColor="#806D63"
                      value={guestCity}
                      onChangeText={setGuestCity}
                      style={styles.addrInput}
                    />
                    {locationApproximate ? (
                      <Text style={styles.locationHint}>
                        Map found an approximate area — add house/street or a
                        nearby landmark so the rider can find you.
                      </Text>
                    ) : null}
                    {guestLat != null && guestLng != null ? (
                      <Text style={styles.coordsNote}>
                        Pin saved: {guestLat.toFixed(5)}, {guestLng.toFixed(5)}
                      </Text>
                    ) : null}
                    {selectedAddress ? (
                      <Pressable onPress={() => setShowAddressForm(false)}>
                        <Text style={styles.editLink}>
                          Use saved address instead
                        </Text>
                      </Pressable>
                    ) : null}
                  </>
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
                  {restaurant?.address?.trim() ||
                    "Pickup at the counter — ask staff when you arrive"}
                </Text>
                <Text style={styles.deliveryEstimate}>
                  Ready in ~{Math.max(15, Math.round(etaMins * 0.6))} minutes
                </Text>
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
                      style={[
                        styles.tipChip,
                        riderTip === n && styles.tipChipActive,
                      ]}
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

            {renderBillBreakdown()}
          </>
        )}

        {/* ── STEP: PAYMENT ── */}
        {step === "payment" && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Payment Method</Text>
              <Text style={styles.sectionHint}>
                Choose how you want to pay for this order
              </Text>
              <View style={styles.paymentOptions}>
                {PAYMENT_OPTIONS.filter((opt) =>
                  paymentMethods.includes(opt.id)
                ).map(({ id, label, hint, Icon }) => {
                  const active = paymentMethod === id;
                  return (
                    <Pressable
                      key={id}
                      style={[
                        styles.payOption,
                        active && styles.payOptionActive,
                      ]}
                      onPress={() => setPaymentMethod(id)}
                    >
                      <View
                        style={[
                          styles.payIconWrap,
                          active && styles.payIconWrapActive,
                        ]}
                      >
                        <Icon
                          size={18}
                          color={active ? "#FFFFFF" : "#3A2018"}
                        />
                      </View>
                      <View style={styles.payCopy}>
                        <Text style={styles.payOptionText}>{label}</Text>
                        <Text style={styles.payOptionHint}>{hint}</Text>
                      </View>
                      <View
                        style={[
                          styles.payRadio,
                          active && styles.payRadioActive,
                        ]}
                      >
                        {active ? <View style={styles.payRadioDot} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {isTransferMethod(paymentMethod) ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Send payment</Text>
                <Text style={styles.sectionHint}>
                  Transfer the order total, then optionally add your TID and a
                  screenshot. The restaurant confirms when money arrives.
                </Text>
                {paymentMethodDetails[paymentMethod] ? (
                  <View style={styles.transferBox}>
                    <Text style={styles.transferLabel}>
                      {paymentMethodDetails[paymentMethod]?.label} number
                    </Text>
                    <Text style={styles.transferNumber}>
                      {paymentMethodDetails[paymentMethod]?.account_number}
                    </Text>
                    {paymentMethodDetails[paymentMethod]?.account_title ? (
                      <Text style={styles.transferTitle}>
                        {paymentMethodDetails[paymentMethod]?.account_title}
                      </Text>
                    ) : null}
                    <Text style={styles.transferAmount}>
                      Amount due: Rs. {grandTotal}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.sectionHint}>
                    Account details unavailable. Choose another method or ask
                    the restaurant.
                  </Text>
                )}
                <Text style={[styles.sectionHint, { marginTop: 12 }]}>
                  Transfer reference / TID (optional)
                </Text>
                <TextInput
                  placeholder="e.g. 1234567890"
                  placeholderTextColor="#806D63"
                  value={transferReference}
                  onChangeText={setTransferReference}
                  style={styles.voucherInput}
                  autoCapitalize="characters"
                />
                <Pressable
                  style={[styles.applyBtn, { marginTop: 12, alignSelf: "flex-start" }]}
                  onPress={async () => {
                    const perm =
                      await ImagePicker.requestMediaLibraryPermissionsAsync();
                    if (!perm.granted) {
                      showAlert(
                        "Allow photo access to attach a payment screenshot.",
                        "Permission needed"
                      );
                      return;
                    }
                    const result = await ImagePicker.launchImageLibraryAsync({
                      mediaTypes: ["images"],
                      quality: 0.7,
                    });
                    if (!result.canceled && result.assets?.[0]?.uri) {
                      setProofImageUri(result.assets[0].uri);
                    }
                  }}
                >
                  <Text style={styles.applyBtnText}>
                    {proofImageUri
                      ? "Change screenshot"
                      : "Attach screenshot (optional)"}
                  </Text>
                </Pressable>
                {proofImageUri ? (
                  <Image
                    source={{ uri: proofImageUri }}
                    style={styles.proofPreview}
                  />
                ) : null}
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Voucher / Promo Code</Text>
              <Text style={styles.voucherHint}>
                Only one voucher can be applied per order.
              </Text>
              <LiveVoucherBanner
                compact
                onSelectCode={(code) => {
                  void handleApplyVoucher(code);
                }}
              />
              {hasActiveVoucher ? (
                <View style={styles.voucherAppliedRow}>
                  <Text style={styles.voucherApplied}>
                    Applied {appliedVoucherCode.toUpperCase()} — Rs.{" "}
                    {voucherDiscount} off
                  </Text>
                  <Pressable
                    onPress={clearVoucher}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Remove voucher"
                  >
                    <Text style={styles.voucherRemove}>Remove</Text>
                  </Pressable>
                </View>
              ) : null}
              <View style={[styles.voucherRow, { marginTop: 10 }]}>
                <TextInput
                  placeholder={
                    hasActiveVoucher
                      ? "Enter another code to replace"
                      : "Enter promo code"
                  }
                  placeholderTextColor="#806D63"
                  value={voucherCode}
                  onChangeText={(t) => {
                    setVoucherCode(t.toUpperCase());
                    // Typing a different code clears the active discount until Apply.
                    if (
                      appliedVoucherCode &&
                      t.trim().toUpperCase() !==
                        appliedVoucherCode.toUpperCase()
                    ) {
                      setVoucherDiscount(0);
                      setAppliedVoucherCode("");
                    }
                  }}
                  autoCapitalize="characters"
                  style={styles.voucherInput}
                />
                <Pressable
                  style={styles.applyBtn}
                  onPress={() => void handleApplyVoucher()}
                  disabled={voucherBusy}
                >
                  <Text style={styles.applyBtnText}>
                    {voucherBusy
                      ? "…"
                      : hasActiveVoucher
                        ? "Replace"
                        : "Apply"}
                  </Text>
                </Pressable>
              </View>
            </View>

            {renderBillBreakdown()}
          </>
        )}

        {/* ── STEP: REVIEW ── */}
        {step === "review" && (
          <>
            <View style={styles.card}>
              <Pressable
                style={styles.orderToggle}
                onPress={() => setOrderExpanded((v) => !v)}
              >
                <View>
                  <Text style={styles.cardTitle}>
                    Your Order ({items.length} items)
                  </Text>
                  <Text style={styles.sectionHint}>
                    Tap to {orderExpanded ? "collapse" : "edit quantities"}
                  </Text>
                </View>
                {orderExpanded ? (
                  <ChevronUp size={18} color="#3A2018" />
                ) : (
                  <ChevronDown size={18} color="#3A2018" />
                )}
              </Pressable>
              {orderExpanded ? (
                <>
                  {renderOrderEditor(true)}
                  <Pressable
                    style={styles.editOrderLink}
                    onPress={() => setStep("cart")}
                  >
                    <Text style={styles.editLink}>Edit full cart</Text>
                    <ChevronRight size={14} color="#D9A51C" />
                  </Pressable>
                </>
              ) : (
                <View style={styles.collapsedOrder}>
                  {items.slice(0, 3).map((item) => (
                    <Text key={item.cart_id} style={styles.collapsedLine}>
                      {item.quantity}× {item.menu_item.name}
                    </Text>
                  ))}
                  {items.length > 3 ? (
                    <Text style={styles.collapsedLine}>
                      +{items.length - 3} more
                    </Text>
                  ) : null}
                </View>
              )}
            </View>

            <View style={styles.card}>
              <View style={styles.summaryRow}>
                <Text style={styles.billLabel}>Fulfillment</Text>
                <Pressable onPress={() => setStep("delivery")}>
                  <Text style={styles.summaryValueLink}>
                    {orderType === "delivery" ? "Delivery" : "Pickup"} · Change
                  </Text>
                </Pressable>
              </View>
              {orderType === "delivery" && selectedAddress ? (
                <Text style={styles.addressDetail}>
                  {selectedAddress.label}: {selectedAddress.address_line_1}
                </Text>
              ) : null}
              <View style={[styles.summaryRow, { marginTop: 10 }]}>
                <Text style={styles.billLabel}>Payment</Text>
                <Pressable onPress={() => setStep("payment")}>
                  <Text style={styles.summaryValueLink}>
                    {paymentMethodLabel(paymentMethod)} · Change
                  </Text>
                </Pressable>
              </View>
              <View style={[styles.summaryRow, { marginTop: 10 }]}>
                <Text style={styles.billLabel}>Phone</Text>
                <Pressable onPress={() => openPhoneGate(false)}>
                  <Text
                    style={[
                      styles.summaryValueLink,
                      !hasAccountPhone && styles.summaryValueWarn,
                    ]}
                  >
                    {hasAccountPhone ? accountPhone : "Add phone"} · Edit
                  </Text>
                </Pressable>
              </View>
            </View>

            {renderBillBreakdown()}

            <View style={styles.securityRow}>
              <ShieldCheck size={14} color="#4D8A35" />
              <Text style={styles.securityText}>
                Cart saved on this device · kitchen gets live updates
              </Text>
            </View>
          </>
        )}
      </ScrollView>

      <View
        style={[
          styles.bottomBarWrap,
          { marginBottom: Math.max(tabClearance, 72) },
        ]}
      >
        <View style={styles.bottomBar}>
          <View style={styles.bottomTotalBlock}>
            <Text style={styles.bottomTotalLabel}>Total Amount</Text>
            <Text style={styles.bottomTotalValue}>Rs. {grandTotal}</Text>
          </View>
          {step === "review" ? (
            <Pressable
              style={[
                styles.continueBtn,
                placeDisabled && styles.continueBtnDisabled,
              ]}
              onPress={handlePlaceOrder}
              disabled={placeDisabled}
            >
              {isPlacing ? (
                <ActivityIndicator color={placeDisabled ? "#FFFCF7" : "#3A2018"} />
              ) : (
                <>
                  <Text
                    style={[
                      styles.continueBtnText,
                      placeDisabled && styles.continueBtnTextDisabled,
                    ]}
                    numberOfLines={1}
                  >
                    {storeClosed
                      ? "Store Closed"
                      : belowMin
                        ? `Min Rs. ${minOrder}`
                        : orderType === "pickup"
                          ? "Place Pickup"
                          : "Place Order"}
                  </Text>
                  {!storeClosed && !belowMin ? (
                    <ChevronRight size={18} color="#3A2018" strokeWidth={3} />
                  ) : null}
                </>
              )}
            </Pressable>
          ) : (
            <Pressable
              style={[
                styles.continueBtn,
                step === "cart" && belowMin && styles.continueBtnDisabled,
                step === "delivery" &&
                  !canContinueFromDelivery() &&
                  styles.continueBtnDisabled,
              ]}
              onPress={() => void goNext()}
              disabled={step === "cart" && belowMin}
            >
              <Text
                style={[
                  styles.continueBtnText,
                  ((step === "cart" && belowMin) ||
                    (step === "delivery" && !canContinueFromDelivery())) &&
                    styles.continueBtnTextDisabled,
                ]}
                numberOfLines={1}
              >
                {step === "cart"
                  ? "Continue"
                  : step === "delivery"
                    ? "Continue"
                    : "Review"}
              </Text>
              <ChevronRight
                size={18}
                color={
                  (step === "cart" && belowMin) ||
                  (step === "delivery" && !canContinueFromDelivery())
                    ? "#FFFCF7"
                    : "#3A2018"
                }
                strokeWidth={3}
              />
            </Pressable>
          )}
        </View>
      </View>

      <ItemCustomizeModal
        item={customizingItem}
        categories={categories ?? []}
        onClose={closeCustomize}
        onAdd={handleCustomizeSave}
        initialModifiers={editInitial?.modifiers}
        initialQuantity={editInitial?.quantity}
        initialNotes={editInitial?.notes}
        submitLabel={editingCartId ? "Update item" : undefined}
      />

      <PhoneEditModal
        visible={phoneModal}
        placeAfterSave={placeAfterPhone}
        onClose={() => {
          setPhoneModal(false);
          setPlaceAfterPhone(false);
        }}
        onSuccess={() => {
          void handlePhoneVerified();
        }}
      />
      </ScreenTransition>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFCF7" },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "rgba(217, 54, 43, 0.1)",
  },
  clearText: { fontSize: 12, fontWeight: "700", color: "#D9362B" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  stepItem: { alignItems: "center", gap: 4, minWidth: 52 },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
    alignItems: "center",
    justifyContent: "center",
  },
  stepDotActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  stepDotDone: {
    backgroundColor: "#D9A51C",
    borderColor: "#D9A51C",
  },
  stepDotText: { fontSize: 11, fontWeight: "800", color: "#806D63" },
  stepDotTextOn: { color: "#FFFFFF" },
  stepLabel: { fontSize: 9, fontWeight: "700", color: "#806D63" },
  stepLabelOn: { color: "#3A2018" },
  stepLine: {
    flex: 1,
    height: 2,
    backgroundColor: "#E9DED5",
    marginBottom: 14,
    marginHorizontal: 2,
  },
  stepLineOn: { backgroundColor: "#D9A51C" },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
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
  sectionHint: {
    fontSize: 11,
    color: "#806D63",
    marginTop: 2,
    marginBottom: 8,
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
  locationBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 14,
    paddingVertical: 11,
    marginBottom: 10,
  },
  locationBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#3A2018",
  },
  locationHint: {
    fontSize: 11,
    lineHeight: 16,
    color: "#A67C00",
    backgroundColor: "rgba(217, 165, 28, 0.12)",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
  },
  addrInput: {
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    paddingHorizontal: 12,
    textAlignVertical: "top",
    paddingVertical: 10,
    color: "#2B1A15",
    fontSize: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  addrInputError: {
    borderColor: "#D9362B",
    marginBottom: 4,
  },
  fieldError: {
    fontSize: 11,
    fontWeight: "700",
    color: "#D9362B",
    marginBottom: 8,
    marginTop: -2,
  },
  coordsNote: {
    fontSize: 10,
    color: "#806D63",
    marginBottom: 6,
  },
  savedAddrRow: {
    gap: 8,
    marginTop: 10,
  },
  savedAddrChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  savedAddrChipActive: {
    backgroundColor: "#3A2018",
    borderColor: "#3A2018",
  },
  savedAddrChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#806D63",
  },
  savedAddrChipTextActive: {
    color: "#FFFFFF",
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
  cartItemMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cartItemImg: { width: 56, height: 56, borderRadius: 14 },
  cartItemImgCompact: { width: 48, height: 48, borderRadius: 12 },
  cartItemInfo: { flex: 1 },
  cartItemName: { fontSize: 13, fontWeight: "800", color: "#2B1A15" },
  cartItemModifiers: { fontSize: 10, color: "#806D63", marginTop: 2 },
  cartItemReward: {
    fontSize: 10,
    fontWeight: "700",
    color: "#8A5A28",
    marginTop: 2,
  },
  cartItemNotes: {
    fontSize: 10,
    color: "#D9A51C",
    fontStyle: "italic",
    marginTop: 2,
  },
  cartItemEditHint: {
    fontSize: 10,
    fontWeight: "700",
    color: "#D9A51C",
    marginTop: 3,
  },
  cartItemPrice: {
    fontSize: 12,
    fontWeight: "800",
    color: "#3A2018",
    marginTop: 3,
  },
  cartItemPriceFree: {
    color: "#4D8A35",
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
  voucherHint: {
    marginTop: 2,
    marginBottom: 8,
    fontSize: 11,
    fontWeight: "600",
    color: "#806D63",
  },
  voucherAppliedRow: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  voucherApplied: {
    flex: 1,
    fontSize: 12,
    fontWeight: "800",
    color: "#4D8A35",
  },
  voucherRemove: {
    fontSize: 12,
    fontWeight: "800",
    color: "#D9362B",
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
  applyBtnText: { color: "#FFFFFF", fontWeight: "900", fontSize: 12 },
  paymentOptions: { gap: 10, marginTop: 4 },
  transferBox: {
    marginTop: 10,
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  transferLabel: { fontSize: 11, fontWeight: "700", color: "#806D63" },
  transferNumber: {
    fontSize: 20,
    fontWeight: "900",
    color: "#3A2018",
    letterSpacing: 0.5,
  },
  transferTitle: { fontSize: 12, fontWeight: "600", color: "#2B1A15" },
  transferAmount: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: "800",
    color: "#D9A51C",
  },
  proofPreview: {
    marginTop: 12,
    width: "100%",
    height: 160,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
  },
  payOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F5EDE4",
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  payOptionActive: {
    borderColor: "#3A2018",
    backgroundColor: "rgba(58, 32, 24, 0.06)",
  },
  payIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  payIconWrapActive: { backgroundColor: "#3A2018" },
  payCopy: { flex: 1, gap: 2 },
  payOptionText: { fontSize: 13, fontWeight: "800", color: "#2B1A15" },
  payOptionHint: { fontSize: 11, color: "#806D63" },
  payRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#C9B8AC",
    alignItems: "center",
    justifyContent: "center",
  },
  payRadioActive: { borderColor: "#3A2018" },
  payRadioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#3A2018",
  },
  orderToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  editOrderLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginTop: 8,
    alignSelf: "flex-start",
  },
  collapsedOrder: { gap: 4, marginTop: 6 },
  collapsedLine: { fontSize: 12, color: "#806D63", fontWeight: "600" },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryValueLink: { fontSize: 12, fontWeight: "700", color: "#D9A51C" },
  summaryValueWarn: { color: "#D9362B" },
  phoneModalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  phoneModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(43, 26, 21, 0.45)",
  },
  phoneModalCard: {
    backgroundColor: "#FFFCF7",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: "#E9DED5",
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 10,
  },
  phoneModalHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E9DED5",
    marginBottom: 6,
  },
  phoneModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  phoneModalTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#2B1A15",
  },
  phoneModalCopy: {
    fontSize: 12,
    lineHeight: 17,
    color: "#806D63",
  },
  phoneInput: {
    backgroundColor: "#F5EDE4",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: "#2B1A15",
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  phoneInputError: {
    borderWidth: 1,
    borderColor: "#D9362B",
  },
  phoneFieldError: {
    color: "#D9362B",
    fontSize: 11,
    fontWeight: "600",
    marginTop: -4,
  },
  phoneSaveBtn: {
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 2,
  },
  phoneSaveText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },
  billCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E9DED5",
    overflow: "hidden",
  },
  billCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#F5EDE4",
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  billCardTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#3A2018",
  },
  billCardBadge: {
    fontSize: 10,
    fontWeight: "800",
    color: "#3A2018",
    backgroundColor: "rgba(217, 165, 28, 0.2)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: "hidden",
  },
  billBody: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
    gap: 8,
  },
  billRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  billLabel: { fontSize: 12, color: "#806D63", fontWeight: "600" },
  billValue: { fontSize: 12, fontWeight: "800", color: "#2B1A15" },
  billValueFree: { color: "#4D8A35" },
  minOrderHint: {
    fontSize: 11,
    color: "#D9362B",
    fontWeight: "700",
    marginHorizontal: 14,
    marginTop: 6,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    marginHorizontal: 10,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#3A2018",
    borderRadius: 16,
  },
  totalLabel: { fontSize: 13, fontWeight: "900", color: "#FFFFFF" },
  totalHint: {
    fontSize: 10,
    fontWeight: "600",
    color: "rgba(255,252,247,0.65)",
    marginTop: 2,
  },
  totalValue: { fontSize: 18, fontWeight: "900", color: "#D9A51C" },
  tipNote: { fontSize: 10, color: "#806D63", marginTop: 6 },
  securityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 6,
  },
  securityText: { fontSize: 11, color: "#806D63" },
  bottomBarWrap: {
    paddingHorizontal: 14,
    paddingTop: 8,
    backgroundColor: "#FFFCF7",
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: "#3A2018",
    borderRadius: 22,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "rgba(217, 165, 28, 0.28)",
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 14,
  },
  bottomTotalBlock: {
    flexShrink: 1,
    paddingRight: 4,
  },
  bottomTotalLabel: {
    fontSize: 10,
    color: "rgba(255,252,247,0.7)",
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  bottomTotalValue: {
    fontSize: 18,
    fontWeight: "900",
    color: "#FFFFFF",
    marginTop: 1,
  },
  continueBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#D9A51C",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    minWidth: 120,
    justifyContent: "center",
  },
  continueBtnDisabled: {
    backgroundColor: "rgba(255,252,247,0.22)",
  },
  continueBtnText: {
    color: "#3A2018",
    fontWeight: "900",
    fontSize: 13,
  },
  continueBtnTextDisabled: {
    color: "#FFFCF7",
  },
  emptyContainer: {
    flex: 1,
    backgroundColor: "#FFFCF7",
  },
  emptyScroll: {
    flexGrow: 1,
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
