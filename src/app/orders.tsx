import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  RefreshControl,
  Share,
  Linking,
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  UIManager,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeInRight,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Clock,
  CheckCircle2,
  ChefHat,
  PackageCheck,
  Truck,
  RotateCcw,
  Share2,
  Star,
  MapPin,
  ExternalLink,
  ChevronDown,
  Phone,
} from "lucide-react-native";
import { useOrderStore } from "@/stores/useOrderStore";
import { useOrdersFocusStore } from "@/stores/useOrdersFocusStore";
import { useEtaCountdown } from "@/hooks/useEtaCountdown";
import { useOrderLiveSync } from "@/hooks/useOrderLiveSync";
import { errorMessage, showAlert } from "@/stores/useAlertStore";
import { mapsQueryFromAddress, openInMaps } from "@/lib/openInMaps";
import { ScreenTransition } from "@/components/ScreenTransition";
import { OrdersSkeleton } from "@/components/Skeleton";
import { ScreenHeader } from "@/components/ScreenHeader";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { TENANT } from "@/constants/tenant";
import { useRestaurantStore } from "@/stores/useRestaurantStore";
import { initiatePaymentForOrder } from "@/lib/api";
import { OrderStatus, CustomerOrder, PaymentMethod } from "@/types";
import {
  paymentMethodLabel,
  paymentStatusLabel,
} from "@/lib/orderPaymentLabels";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function needsPaymentRetry(order: CustomerOrder): boolean {
  if (order.payment_method === "cod") return false;
  const status = order.payment_status;
  return status == null || status === "pending" || status === "failed";
}

function liveLabel(
  status: "offline" | "connecting" | "live" | "polling"
): string {
  switch (status) {
    case "live":
      return "Live";
    case "connecting":
      return "Connecting…";
    case "polling":
      return "Updating…";
    default:
      return "Offline";
  }
}

function statusCopy(order: CustomerOrder): { title: string; hint: string } {
  switch (order.status) {
    case "pending":
      return {
        title: "Order received",
        hint: "Sent to the kitchen",
      };
    case "confirmed":
      return {
        title: "Confirmed",
        hint: "Kitchen has your order",
      };
    case "preparing":
      return {
        title: "Preparing your meal",
        hint: "Fresh dishes coming together",
      };
    case "ready":
      return {
        title: order.order_type === "pickup" ? "Ready for pickup" : "Packed",
        hint:
          order.order_type === "pickup"
            ? "Collect at the counter"
            : "Waiting for the rider",
      };
    case "out_for_delivery":
      return {
        title: "On the way",
        hint: "Rider heading to you",
      };
    case "delivered":
      return {
        title: order.order_type === "pickup" ? "Picked up" : "Delivered",
        hint: "Enjoy your feast",
      };
    case "cancelled":
      return { title: "Cancelled", hint: "This order was cancelled" };
    default:
      return { title: "Updating…", hint: "Hang tight" };
  }
}

const PIPELINE: {
  status: OrderStatus;
  icon: typeof Clock;
}[] = [
  { status: "pending", icon: Clock },
  { status: "confirmed", icon: CheckCircle2 },
  { status: "preparing", icon: ChefHat },
  { status: "ready", icon: PackageCheck },
  { status: "out_for_delivery", icon: Truck },
  { status: "delivered", icon: CheckCircle2 },
];

function stepIndex(status: OrderStatus): number {
  const i = PIPELINE.findIndex((s) => s.status === status);
  return i >= 0 ? i : 0;
}

function formatPlacedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function RateOrderRow({ order }: { order: CustomerOrder }) {
  const rateOrder = useOrderStore((s) => s.rateOrder);
  const [busy, setBusy] = useState(false);

  if (order.status !== "delivered") return null;
  if (order.rating?.score) {
    return (
      <View style={styles.ratedRow}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            size={14}
            color="#D9A51C"
            fill={i < order.rating!.score ? "#D9A51C" : "transparent"}
          />
        ))}
        <Text style={styles.ratedText}>Thanks for rating</Text>
      </View>
    );
  }

  return (
    <View style={styles.rateRow}>
      <Text style={styles.rateLabel}>How was it?</Text>
      <View style={styles.rateStars}>
        {[1, 2, 3, 4, 5].map((score) => (
          <Pressable
            key={score}
            disabled={busy}
            hitSlop={4}
            onPress={() => {
              setBusy(true);
              void rateOrder(order.id, score)
                .catch((e) =>
                  showAlert(
                    errorMessage(e, "Could not save rating"),
                    "Rating"
                  )
                )
                .finally(() => setBusy(false));
            }}
          >
            <Star size={22} color="#D9A51C" fill="transparent" />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ExpandSection({
  title,
  meta,
  children,
  defaultOpen = false,
}: {
  title: string;
  meta?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const chevron = useSharedValue(defaultOpen ? 1 : 0);

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = !open;
    setOpen(next);
    chevron.value = withTiming(next ? 1 : 0, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  };

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevron.value * 180}deg` }],
  }));

  return (
    <View style={styles.section}>
      <Pressable
        style={styles.sectionHeader}
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View style={styles.sectionHeaderCopy}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {meta ? (
            <Text style={styles.sectionMeta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
        <Animated.View style={chevronStyle}>
          <ChevronDown size={16} color="#806D63" />
        </Animated.View>
      </Pressable>
      {open ? <View style={styles.sectionBody}>{children}</View> : null}
    </View>
  );
}

function ActiveOrderCard({
  order,
  feedStatus,
  highlighted,
  index,
}: {
  order: CustomerOrder;
  feedStatus: "offline" | "connecting" | "live" | "polling";
  highlighted?: boolean;
  index: number;
}) {
  const eta = useEtaCountdown(order);
  const fetchMyOrders = useOrderStore((s) => s.fetchMyOrders);
  const [payBusy, setPayBusy] = useState(false);
  const copy = statusCopy(order);
  const visiblePipeline =
    order.order_type === "pickup"
      ? PIPELINE.filter((s) => s.status !== "out_for_delivery")
      : PIPELINE;
  const currentIdx = Math.max(
    0,
    visiblePipeline.findIndex((s) => s.status === order.status)
  );
  // If status was filtered out (shouldn't), fall back to last completed-ish.
  const safeIdx =
    currentIdx >= 0
      ? currentIdx
      : Math.min(
          visiblePipeline.length - 1,
          stepIndex(order.status)
        );
  const progress = useSharedValue(
    safeIdx / Math.max(1, visiblePipeline.length - 1)
  );

  useEffect(() => {
    progress.value = withTiming(
      safeIdx / Math.max(1, visiblePipeline.length - 1),
      { duration: 480, easing: Easing.out(Easing.cubic) }
    );
  }, [safeIdx, visiblePipeline.length, progress]);

  const progressStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  const restaurantName =
    useRestaurantStore.getState().restaurant?.name || TENANT.displayName;

  const retryPayment = async () => {
    setPayBusy(true);
    try {
      const { redirectUrl } = await initiatePaymentForOrder({
        orderId: order.id,
        paymentMethod: order.payment_method as PaymentMethod,
      });
      await fetchMyOrders({ force: true });
      if (redirectUrl) {
        const opened = await Linking.openURL(redirectUrl).then(
          () => true,
          () => false
        );
        if (!opened) {
          showAlert(
            "Open your JazzCash/EasyPaisa app to finish payment if prompted.",
            "Complete payment"
          );
        }
      } else {
        showAlert(
          "Payment was re-started. If your wallet app doesn’t open, pay in-store or contact the restaurant.",
          "Payment"
        );
      }
    } catch (e) {
      showAlert(
        errorMessage(
          e,
          "Couldn’t restart payment. Open your wallet app or ask the restaurant."
        ),
        "Payment"
      );
    } finally {
      setPayBusy(false);
    }
  };

  const shareOrder = () => {
    void Share.share({
      message: `Tracking my ${restaurantName} order ${order.order_number} — status: ${order.status.replace(/_/g, " ")}. ETA ${eta.label}.`,
    });
  };

  const itemCount = order.items.reduce((s, i) => s + i.quantity, 0);
  const pay = paymentStatusLabel(order.payment_status);

  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index * 70, 280))
        .duration(360)
        .easing(Easing.out(Easing.cubic))}
      layout={LinearTransition.springify().damping(18)}
      style={[
        styles.liveCard,
        highlighted && styles.liveCardFocused,
      ]}
    >
      {/* Status hero */}
      <View style={styles.liveHero}>
        <View style={styles.liveHeroTop}>
          <View style={styles.liveBadgeRow}>
            <View
              style={[
                styles.pulsingDot,
                feedStatus === "live" && styles.pulsingDotLive,
                feedStatus === "offline" && styles.pulsingDotOffline,
                (feedStatus === "connecting" || feedStatus === "polling") &&
                  styles.pulsingDotBusy,
              ]}
            />
            <Text style={styles.liveBadgeText}>
              {liveLabel(feedStatus)} ·{" "}
              {order.order_type === "pickup" ? "Pickup" : "Delivery"}
            </Text>
          </View>
          <Pressable
            style={styles.shareBtn}
            onPress={shareOrder}
            accessibilityLabel="Share order status"
          >
            <Share2 size={14} color="#3A2018" />
          </Pressable>
        </View>

        <Text style={styles.liveStatusTitle}>{copy.title}</Text>
        <Text style={styles.liveStatusHint}>{copy.hint}</Text>

        <View style={styles.liveMetaRow}>
          <Text style={styles.orderNumberText}>{order.order_number}</Text>
          <View style={styles.etaPill}>
            <Text style={styles.etaPillLabel}>
              {eta.done ? "Status" : "ETA"}
            </Text>
            <Text style={styles.etaPillValue}>{eta.label}</Text>
          </View>
        </View>
      </View>

      {/* Compact progress rail */}
      <View style={styles.progressBlock}>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, progressStyle]} />
        </View>
        <View style={styles.railRow}>
          {visiblePipeline.map((step, idx) => {
            const Icon = step.icon;
            const done = idx <= safeIdx;
            const current = idx === safeIdx;
            return (
              <Animated.View
                key={step.status}
                entering={FadeInRight.delay(40 + idx * 35).duration(280)}
                style={styles.railStep}
              >
                <View
                  style={[
                    styles.railDot,
                    done && styles.railDotDone,
                    current && styles.railDotCurrent,
                  ]}
                >
                  <Icon
                    size={12}
                    color={current ? "#FFFFFF" : done ? "#D9A51C" : "#9A8B80"}
                    strokeWidth={2.4}
                  />
                </View>
              </Animated.View>
            );
          })}
        </View>
      </View>

      {/* Expandable details — not one giant dump */}
      <ExpandSection
        title="Items"
        meta={`${itemCount} item${itemCount === 1 ? "" : "s"} · Rs. ${order.total}`}
        defaultOpen={false}
      >
        {order.items.map((item, i) => (
          <View key={`${item.item_name}-${i}`} style={styles.summaryItemRow}>
            <Text style={styles.summaryItemText} numberOfLines={2}>
              {item.quantity}× {item.item_name}
            </Text>
            <Text style={styles.summaryItemPrice}>Rs. {item.total_price}</Text>
          </View>
        ))}
        <View style={styles.summaryTotalRow}>
          <Text style={styles.summaryTotalLabel}>Total</Text>
          <Text style={styles.summaryTotalValue}>Rs. {order.total}</Text>
        </View>
      </ExpandSection>

      {order.order_type === "delivery" &&
      order.delivery_address?.address_line_1 ? (
        <ExpandSection
          title="Delivery"
          meta={order.delivery_address.label || "Address"}
        >
          <Text style={styles.deliveryText}>
            {mapsQueryFromAddress(order.delivery_address)}
          </Text>
          <Pressable
            style={styles.mapsBtn}
            onPress={() => {
              void openInMaps({
                latitude: order.delivery_address.latitude,
                longitude: order.delivery_address.longitude,
                label: order.delivery_address.label || "Delivery",
                addressLine: mapsQueryFromAddress(order.delivery_address),
              }).then((ok) => {
                if (!ok) {
                  showAlert(
                    "No map location available for this order.",
                    "Maps"
                  );
                }
              });
            }}
          >
            <ExternalLink size={12} color="#3A2018" strokeWidth={2.5} />
            <Text style={styles.mapsBtnText}>Open in Maps</Text>
          </Pressable>
        </ExpandSection>
      ) : null}

      {order.rider?.name ||
      (order.order_type === "delivery" &&
        order.status === "out_for_delivery") ? (
        <ExpandSection
          title="Rider"
          meta={order.rider?.name || "Assigning…"}
          defaultOpen={order.status === "out_for_delivery"}
        >
          {order.rider?.name ? (
            <>
              <Text style={styles.riderName}>{order.rider.name}</Text>
              {order.rider.phone ? (
                <Pressable
                  style={styles.riderCall}
                  onPress={() => {
                    void Linking.openURL(`tel:${order.rider!.phone}`);
                  }}
                >
                  <Phone size={13} color="#3A2018" />
                  <Text style={styles.riderPhone}>{order.rider.phone}</Text>
                </Pressable>
              ) : null}
              <Text style={styles.riderHint}>
                Live map tracking appears when the kitchen shares rider GPS.
              </Text>
            </>
          ) : (
            <Text style={styles.riderHint}>
              Rider details show here once assigned. Use Open in Maps for your
              delivery pin.
            </Text>
          )}
        </ExpandSection>
      ) : null}

      <View style={styles.paymentStrip}>
        <Text style={styles.paymentMethod}>
          {paymentMethodLabel(order.payment_method)}
        </Text>
        <View
          style={[
            styles.paymentBadge,
            pay.tone === "ok" && styles.paymentBadgeOk,
            pay.tone === "warn" && styles.paymentBadgeWarn,
            pay.tone === "bad" && styles.paymentBadgeBad,
          ]}
        >
          <Text style={styles.paymentBadgeText}>{pay.label}</Text>
        </View>
      </View>

      {needsPaymentRetry(order) ? (
        <Pressable
          style={[styles.retryPayBtn, payBusy && { opacity: 0.7 }]}
          disabled={payBusy}
          onPress={() => {
            void retryPayment();
          }}
        >
          {payBusy ? (
            <ActivityIndicator color="#3A2018" />
          ) : (
            <Text style={styles.retryPayText}>Retry payment</Text>
          )}
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

function PastOrderCard({
  order,
  index,
  onReorder,
}: {
  order: CustomerOrder;
  index: number;
  onReorder: (order: CustomerOrder) => void;
}) {
  const [open, setOpen] = useState(false);
  const chevron = useSharedValue(0);
  const cancelled = order.status === "cancelled";
  const itemPreview = order.items
    .slice(0, 2)
    .map((i) => `${i.quantity}× ${i.item_name}`)
    .join(", ");
  const more =
    order.items.length > 2 ? ` +${order.items.length - 2} more` : "";

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = !open;
    setOpen(next);
    chevron.value = withTiming(next ? 1 : 0, { duration: 220 });
  };

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${chevron.value * 180}deg` }],
  }));

  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(120 + index * 55, 360))
        .duration(320)
        .easing(Easing.out(Easing.cubic))}
      layout={LinearTransition.springify().damping(18)}
      style={styles.pastCard}
    >
      <Pressable
        style={styles.pastHeader}
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View style={styles.pastHeaderCopy}>
          <View style={styles.pastTitleRow}>
            <Text style={styles.pastOrderNum}>{order.order_number}</Text>
            <View
              style={[
                styles.statusChip,
                cancelled ? styles.statusChipBad : styles.statusChipOk,
              ]}
            >
              <Text
                style={[
                  styles.statusChipText,
                  cancelled && styles.statusChipTextBad,
                ]}
              >
                {cancelled ? "Cancelled" : "Delivered"}
              </Text>
            </View>
          </View>
          <Text style={styles.pastDate} numberOfLines={1}>
            {formatPlacedAt(order.placed_at)} · Rs. {order.total}
          </Text>
          {!open ? (
            <Text style={styles.pastPreview} numberOfLines={1}>
              {itemPreview}
              {more}
            </Text>
          ) : null}
        </View>
        <Animated.View style={chevronStyle}>
          <ChevronDown size={16} color="#806D63" />
        </Animated.View>
      </Pressable>

      {open ? (
        <View style={styles.pastBody}>
          {order.items.map((item, idx) => (
            <View key={idx} style={styles.summaryItemRow}>
              <Text style={styles.summaryItemText}>
                {item.quantity}× {item.item_name}
              </Text>
              <Text style={styles.summaryItemPrice}>Rs. {item.total_price}</Text>
            </View>
          ))}
          <RateOrderRow order={order} />
          {!cancelled ? (
            <Pressable
              style={styles.reorderBtn}
              onPress={() => onReorder(order)}
            >
              <RotateCcw size={13} color="#3A2018" strokeWidth={2.5} />
              <Text style={styles.reorderText}>Reorder</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );
}

export default function OrdersScreen() {
  const router = useRouter();
  const activeOrder = useOrderStore((s) => s.activeOrder);
  const activeOrders = useOrderStore((s) => s.activeOrders);
  const pastOrders = useOrderStore((s) => s.pastOrders);
  const isLoading = useOrderStore((s) => s.isLoading);
  const liveStatus = useOrderStore((s) => s.liveStatus);
  const fetchMyOrders = useOrderStore((s) => s.fetchMyOrders);
  const reorderToCart = useOrderStore((s) => s.reorderToCart);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);
  const focusOrderId = useOrdersFocusStore((s) => s.focusOrderId);
  const consumeFocusOrderId = useOrdersFocusStore((s) => s.consumeFocusOrderId);
  const scrollRef = useRef<ScrollView>(null);
  const [highlightId, setHighlightId] = useState<number | null>(null);

  useOrderLiveSync();

  useEffect(() => {
    const id = consumeFocusOrderId();
    if (id == null) return;
    setHighlightId(id);
    void fetchMyOrders({ force: true }).finally(() => {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      });
    });
    const t = setTimeout(() => setHighlightId(null), 8000);
    return () => clearTimeout(t);
  }, [focusOrderId, consumeFocusOrderId, fetchMyOrders]);

  const onPullRefresh = useCallback(async () => {
    await Promise.all([
      fetchMyOrders({ force: true }),
      fetchStatus({ force: true }),
    ]);
  }, [fetchMyOrders, fetchStatus]);
  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  const handleReorder = useCallback(
    (order: CustomerOrder) => {
      const n = reorderToCart(order);
      if (n === 0) {
        showAlert(
          "Those items are unavailable right now. Browse the menu instead.",
          "Reorder"
        );
        router.push("/menu");
        return;
      }
      showAlert(
        `Added ${n} item${n === 1 ? "" : "s"} to your cart.`,
        "Reorder"
      );
      router.push("/cart");
    },
    [reorderToCart, router]
  );

  const liveActive = useMemo(() => {
    const list =
      activeOrders.length > 0 ? activeOrders : activeOrder ? [activeOrder] : [];
    if (highlightId == null) return list;
    return [...list].sort((a, b) => {
      if (a.id === highlightId) return -1;
      if (b.id === highlightId) return 1;
      return 0;
    });
  }, [activeOrders, activeOrder, highlightId]);

  const ordersBooting =
    isLoading && liveActive.length === 0 && pastOrders.length === 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenTransition route="/orders">
        <ScreenHeader
          title="Orders"
          subtitle="Live kitchen updates"
          showBack
          right={
            <View style={styles.liveChip}>
              <View
                style={[
                  styles.liveChipDot,
                  liveStatus === "live" && styles.pulsingDotLive,
                  liveStatus === "offline" && styles.pulsingDotOffline,
                  (liveStatus === "connecting" || liveStatus === "polling") &&
                    styles.pulsingDotBusy,
                ]}
              />
              <Text style={styles.liveChipText}>{liveLabel(liveStatus)}</Text>
            </View>
          }
        />

        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl {...refreshControlProps} />}
        >
          {ordersBooting ? (
            <OrdersSkeleton />
          ) : (
            <>
              <Text style={styles.blockLabel}>
                {liveActive.length > 0 ? "In progress" : "Active"}
              </Text>

              {liveActive.length > 0 ? (
                liveActive.map((order, index) => (
                  <ActiveOrderCard
                    key={order.id}
                    order={order}
                    feedStatus={liveStatus}
                    highlighted={order.id === highlightId}
                    index={index}
                  />
                ))
              ) : (
                <Animated.View
                  entering={FadeInDown.duration(320)}
                  style={styles.emptyActive}
                >
                  <View style={styles.emptyIcon}>
                    <Clock size={22} color="#D9A51C" />
                  </View>
                  <Text style={styles.emptyTitle}>Nothing cooking</Text>
                  <Text style={styles.emptySub}>
                    When you place an order, live kitchen updates show up here.
                  </Text>
                  <AnimatedPressable
                    style={styles.orderNowBtn}
                    onPress={() => router.push("/menu")}
                  >
                    <Text style={styles.orderNowBtnText}>Browse menu</Text>
                  </AnimatedPressable>
                </Animated.View>
              )}

              <View style={styles.pastSection}>
                <Text style={styles.blockLabel}>History</Text>
                {pastOrders.length === 0 ? (
                  <Text style={styles.pastEmpty}>No past orders yet.</Text>
                ) : (
                  pastOrders.map((order, index) => (
                    <PastOrderCard
                      key={order.id}
                      order={order}
                      index={index}
                      onReorder={handleReorder}
                    />
                  ))
                )}
              </View>
            </>
          )}
        </ScrollView>
      </ScreenTransition>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFCF7" },
  liveChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  liveChipDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#806D63",
  },
  liveChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#3A2018",
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#806D63",
  },
  pulsingDotLive: { backgroundColor: "#4D8A35" },
  pulsingDotOffline: { backgroundColor: "#D9362B" },
  pulsingDotBusy: { backgroundColor: "#D9A51C" },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 110, gap: 12 },
  blockLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#806D63",
    letterSpacing: 0.2,
    marginBottom: 2,
    marginTop: 4,
  },

  liveCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 22,
    overflow: "hidden",
    marginBottom: 4,
  },
  liveCardFocused: {
    borderColor: "#D9A51C",
    borderWidth: 1.5,
  },
  liveHero: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    backgroundColor: "#FFFCF7",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E9DED5",
    gap: 4,
  },
  liveHeroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  liveBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  liveBadgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#5C463C",
    letterSpacing: 0.2,
  },
  liveStatusTitle: {
    marginTop: 6,
    fontSize: 20,
    fontWeight: "800",
    color: "#2B1A15",
    letterSpacing: -0.4,
  },
  liveStatusHint: {
    fontSize: 13,
    fontWeight: "500",
    color: "#806D63",
  },
  liveMetaRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  orderNumberText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  etaPill: {
    alignItems: "flex-end",
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  etaPillLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "#806D63",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  etaPillValue: {
    fontSize: 15,
    fontWeight: "900",
    color: "#D9A51C",
  },
  shareBtn: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },

  progressBlock: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    gap: 10,
  },
  progressTrack: {
    height: 3,
    backgroundColor: "#E9DED5",
    borderRadius: 2,
    overflow: "hidden",
  },
  progressFill: {
    height: 3,
    backgroundColor: "#D9A51C",
    borderRadius: 2,
  },
  railRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  railStep: {
    alignItems: "center",
  },
  railDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  railDotDone: {
    backgroundColor: "rgba(217,165,28,0.18)",
  },
  railDotCurrent: {
    backgroundColor: "#3A2018",
  },

  section: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E9DED5",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  sectionHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
  },
  sectionMeta: {
    fontSize: 11,
    fontWeight: "600",
    color: "#806D63",
  },
  sectionBody: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 6,
  },

  summaryItemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  summaryItemText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#2B1A15",
  },
  summaryItemPrice: {
    fontSize: 12,
    fontWeight: "800",
    color: "#3A2018",
  },
  summaryTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E9DED5",
    paddingTop: 8,
    marginTop: 4,
  },
  summaryTotalLabel: { fontSize: 13, fontWeight: "800", color: "#2B1A15" },
  summaryTotalValue: { fontSize: 14, fontWeight: "900", color: "#3A2018" },

  deliveryText: {
    fontSize: 12,
    color: "#5C463C",
    lineHeight: 17,
    fontWeight: "500",
  },
  mapsBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    marginTop: 4,
  },
  mapsBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#3A2018",
  },

  riderName: { fontSize: 14, fontWeight: "800", color: "#2B1A15" },
  riderCall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    marginTop: 2,
  },
  riderPhone: { fontSize: 13, color: "#3A2018", fontWeight: "700" },
  riderHint: { fontSize: 11, color: "#806D63", marginTop: 4, lineHeight: 15 },

  paymentStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E9DED5",
  },
  paymentMethod: {
    fontSize: 12,
    fontWeight: "700",
    color: "#3A2018",
    flex: 1,
  },
  paymentBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#E9DED5",
  },
  paymentBadgeOk: { backgroundColor: "#D8F0C8" },
  paymentBadgeWarn: { backgroundColor: "#F5E6B8" },
  paymentBadgeBad: { backgroundColor: "#F5D0CB" },
  paymentBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#2B1A15",
  },
  retryPayBtn: {
    marginHorizontal: 16,
    marginBottom: 14,
    alignItems: "center",
    backgroundColor: "#FFF4DE",
    borderWidth: 1,
    borderColor: "#F0E0B8",
    borderRadius: 12,
    paddingVertical: 11,
  },
  retryPayText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },

  emptyActive: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 16, fontWeight: "800", color: "#2B1A15" },
  emptySub: {
    fontSize: 12,
    color: "#806D63",
    textAlign: "center",
    lineHeight: 17,
    maxWidth: 260,
  },
  orderNowBtn: {
    backgroundColor: "#3A2018",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
    marginTop: 8,
  },
  orderNowBtnText: { fontSize: 13, fontWeight: "800", color: "#FFFFFF" },

  pastSection: { marginTop: 10, gap: 10 },
  pastEmpty: { fontSize: 12, color: "#806D63", marginTop: 2 },
  pastCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 18,
    overflow: "hidden",
  },
  pastHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  pastHeaderCopy: { flex: 1, minWidth: 0, gap: 3 },
  pastTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  pastOrderNum: { fontSize: 13, fontWeight: "800", color: "#2B1A15" },
  pastDate: { fontSize: 11, color: "#806D63", fontWeight: "600" },
  pastPreview: { fontSize: 11, color: "#5C463C", marginTop: 2 },
  statusChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  statusChipOk: { backgroundColor: "rgba(77, 138, 53, 0.14)" },
  statusChipBad: { backgroundColor: "rgba(217, 54, 43, 0.12)" },
  statusChipText: { fontSize: 10, fontWeight: "800", color: "#4D8A35" },
  statusChipTextBad: { color: "#D9362B" },
  pastBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E9DED5",
    paddingTop: 10,
  },
  reorderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginTop: 6,
  },
  reorderText: { fontSize: 12, fontWeight: "800", color: "#3A2018" },
  rateRow: { marginTop: 6, gap: 6 },
  rateLabel: { fontSize: 12, fontWeight: "700", color: "#806D63" },
  rateStars: { flexDirection: "row", gap: 8 },
  ratedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  ratedText: { fontSize: 11, color: "#806D63", marginLeft: 4 },
});
