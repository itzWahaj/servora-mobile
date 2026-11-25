import React from "react";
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
} from "react-native";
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

function RateOrderRow({ order }: { order: CustomerOrder }) {
  const rateOrder = useOrderStore((s) => s.rateOrder);
  const [busy, setBusy] = React.useState(false);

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
      <Text style={styles.rateLabel}>Rate this order</Text>
      <View style={styles.rateStars}>
        {[1, 2, 3, 4, 5].map((score) => (
          <Pressable
            key={score}
            disabled={busy}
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
            <Star size={20} color="#D9A51C" fill="transparent" />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ActiveOrderCard({
  order,
  feedStatus,
  highlighted,
}: {
  order: CustomerOrder;
  feedStatus: "offline" | "connecting" | "live" | "polling";
  highlighted?: boolean;
}) {
  const eta = useEtaCountdown(order);
  const fetchMyOrders = useOrderStore((s) => s.fetchMyOrders);
  const [payBusy, setPayBusy] = React.useState(false);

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

  const steps: {
    status: OrderStatus;
    title: string;
    desc: string;
    icon: typeof Clock;
  }[] = [
    {
      status: "pending",
      title: "Order Received",
      desc: "Sent to the lounge kitchen",
      icon: Clock,
    },
    {
      status: "confirmed",
      title: "Order Confirmed",
      desc: "Chef acknowledged your order",
      icon: CheckCircle2,
    },
    {
      status: "preparing",
      title: "Preparing Your Meal",
      desc: "Fresh dishes coming together",
      icon: ChefHat,
    },
    {
      status: "ready",
      title: "Ready & Packed",
      desc:
        order.order_type === "pickup"
          ? "Ready for counter pickup"
          : "Packaged hot for delivery",
      icon: PackageCheck,
    },
    {
      status: "out_for_delivery",
      title: "Courier on the Way",
      desc: "Rider navigating to your address",
      icon: Truck,
    },
    {
      status: "delivered",
      title: order.order_type === "pickup" ? "Picked up" : "Delivered",
      desc: "Enjoy your feast!",
      icon: CheckCircle2,
    },
  ];

  const getStepIndex = (status: OrderStatus) => {
    switch (status) {
      case "pending":
        return 0;
      case "confirmed":
        return 1;
      case "preparing":
        return 2;
      case "ready":
        return 3;
      case "out_for_delivery":
        return 4;
      case "delivered":
        return 5;
      default:
        return 0;
    }
  };

  const currentStepIdx = getStepIndex(order.status);

  const restaurantName =
    useRestaurantStore.getState().restaurant?.name || TENANT.displayName;

  const shareOrder = () => {
    void Share.share({
      message: `Tracking my ${restaurantName} order ${order.order_number} — status: ${order.status.replace(/_/g, " ")}. ETA ${eta.label}.`,
    });
  };

  return (
    <View
      style={[
        styles.activeOrderCard,
        highlighted && styles.activeOrderCardFocused,
      ]}
    >
      <View style={styles.activeHeader}>
        <View>
          <View style={styles.activeBadgeRow}>
            <View
              style={[
                styles.pulsingDot,
                feedStatus === "live" && styles.pulsingDotLive,
                feedStatus === "offline" && styles.pulsingDotOffline,
              ]}
            />
            <Text style={styles.activeBadgeText}>
              {liveLabel(feedStatus).toUpperCase()} ·{" "}
              {order.order_type === "pickup" ? "PICKUP" : "DELIVERY"}
            </Text>
          </View>
          <Text style={styles.orderNumberText}>{order.order_number}</Text>
        </View>

        <View style={styles.etaContainer}>
          <Text style={styles.etaLabel}>
            {eta.done ? "Status" : "Countdown"}
          </Text>
          <Text style={styles.etaTime}>{eta.label}</Text>
          <Pressable style={styles.shareBtn} onPress={shareOrder}>
            <Share2 size={12} color="#3A2018" />
          </Pressable>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${(currentStepIdx / (steps.length - 1)) * 100}%` },
          ]}
        />
      </View>

      <View style={styles.stepperContainer}>
        {steps.map((step, idx) => {
          const Icon = step.icon;
          const isCompleted = idx <= currentStepIdx;
          const isCurrent = idx === currentStepIdx;

          return (
            <View key={step.status} style={styles.stepRow}>
              <View style={styles.stepLeft}>
                <View
                  style={[
                    styles.stepIconCircle,
                    isCompleted && styles.stepIconCircleCompleted,
                    isCurrent && styles.stepIconCircleCurrent,
                  ]}
                >
                  <Icon
                    size={14}
                    color={
                      isCompleted
                        ? isCurrent
                          ? "#FFFFFF"
                          : "#D9A51C"
                        : "#806D63"
                    }
                    strokeWidth={2.5}
                  />
                </View>
                {idx < steps.length - 1 && (
                  <View
                    style={[
                      styles.stepLine,
                      idx < currentStepIdx && styles.stepLineCompleted,
                    ]}
                  />
                )}
              </View>

              <View style={styles.stepInfo}>
                <Text
                  style={[
                    styles.stepTitle,
                    isCompleted && styles.stepTitleCompleted,
                    isCurrent && styles.stepTitleCurrent,
                  ]}
                >
                  {step.title}
                </Text>
                <Text style={styles.stepDesc}>{step.desc}</Text>
              </View>
            </View>
          );
        })}
      </View>

      {order.order_type === "delivery" &&
        order.delivery_address?.address_line_1 && (
          <View style={styles.deliveryBlock}>
            <View style={styles.deliveryHeader}>
              <MapPin size={14} color="#D9A51C" />
              <Text style={styles.deliveryLabel}>
                {order.delivery_address.label || "Delivery"}
                {typeof order.delivery_address.latitude === "number" &&
                typeof order.delivery_address.longitude === "number"
                  ? " · GPS pin"
                  : ""}
              </Text>
            </View>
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
                    showAlert("No map location available for this order.", "Maps");
                  }
                });
              }}
            >
              <ExternalLink size={12} color="#3A2018" strokeWidth={2.5} />
              <Text style={styles.mapsBtnText}>Open in Maps</Text>
            </Pressable>
          </View>
        )}

      <View style={styles.paymentRow}>
        <Text style={styles.paymentMethod}>
          {paymentMethodLabel(order.payment_method)}
        </Text>
        {(() => {
          const pay = paymentStatusLabel(order.payment_status);
          return (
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
          );
        })()}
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

      {order.rider?.name ? (
        <View style={styles.riderBlock}>
          <Text style={styles.riderTitle}>Rider</Text>
          <Text style={styles.riderName}>{order.rider.name}</Text>
          {order.rider.phone ? (
            <Text style={styles.riderPhone}>{order.rider.phone}</Text>
          ) : null}
          <Text style={styles.riderHint}>
            Live map tracking arrives when the kitchen shares rider GPS.
          </Text>
        </View>
      ) : order.order_type === "delivery" &&
        order.status === "out_for_delivery" ? (
        <Text style={styles.riderHintSolo}>
          Rider details appear here once assigned. Use Open in Maps for your
          delivery pin.
        </Text>
      ) : null}

      <View style={styles.activeItemsSummary}>
        <Text style={styles.summaryTitle}>Ordered Items:</Text>
        {order.items.map((item, i) => (
          <View key={i} style={styles.summaryItemRow}>
            <Text style={styles.summaryItemText}>
              {item.quantity}x {item.item_name}
            </Text>
            <Text style={styles.summaryItemPrice}>Rs. {item.total_price}</Text>
          </View>
        ))}
        <View style={styles.summaryTotalRow}>
          <Text style={styles.summaryTotalLabel}>Total:</Text>
          <Text style={styles.summaryTotalValue}>Rs. {order.total}</Text>
        </View>
      </View>
    </View>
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
  const scrollRef = React.useRef<ScrollView>(null);
  const [highlightId, setHighlightId] = React.useState<number | null>(null);

  useOrderLiveSync();

  React.useEffect(() => {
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

  const onPullRefresh = React.useCallback(async () => {
    await Promise.all([
      fetchMyOrders({ force: true }),
      fetchStatus({ force: true }),
    ]);
  }, [fetchMyOrders, fetchStatus]);
  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  const handleReorder = (order: CustomerOrder) => {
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
  };

  const liveActive =
    activeOrders.length > 0 ? activeOrders : activeOrder ? [activeOrder] : [];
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
        {liveActive.length > 0 ? (
          [...liveActive]
            .sort((a, b) => {
              if (highlightId == null) return 0;
              if (a.id === highlightId) return -1;
              if (b.id === highlightId) return 1;
              return 0;
            })
            .map((order) => (
            <ActiveOrderCard
              key={order.id}
              order={order}
              feedStatus={liveStatus}
              highlighted={order.id === highlightId}
            />
          ))
        ) : (
          <View style={styles.noActiveCard}>
            <Clock size={32} color="#D9A51C" />
            <Text style={styles.noActiveTitle}>No Active Orders</Text>
            <Text style={styles.noActiveSub}>
              You don&apos;t have any orders currently in transit.
            </Text>
            <Pressable
              style={styles.orderNowBtn}
              onPress={() => router.push("/menu")}
            >
              <Text style={styles.orderNowBtnText}>Browse Menu</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.pastSection}>
          <Text style={styles.pastSectionTitle}>Past Orders & Receipts</Text>

          <View style={styles.pastList}>
            {pastOrders.length === 0 ? (
              <Text style={styles.pastEmpty}>No past orders yet.</Text>
            ) : (
              pastOrders.map((order) => (
                <View key={order.id} style={styles.pastOrderCard}>
                  <View style={styles.pastHeader}>
                    <View>
                      <Text style={styles.pastOrderNum}>
                        {order.order_number} &bull; {order.restaurant_name}
                      </Text>
                      <Text style={styles.pastDate}>
                        {order.status === "cancelled"
                          ? "Cancelled"
                          : "Delivered"}{" "}
                        &bull; Rs. {order.total}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.deliveredBadge,
                        order.status === "cancelled" && styles.cancelledBadge,
                      ]}
                    >
                      <CheckCircle2
                        size={12}
                        color={
                          order.status === "cancelled" ? "#D9362B" : "#4D8A35"
                        }
                      />
                      <Text
                        style={[
                          styles.deliveredBadgeText,
                          order.status === "cancelled" &&
                            styles.cancelledBadgeText,
                        ]}
                      >
                        {order.status === "cancelled"
                          ? "Cancelled"
                          : "Delivered"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.pastItemsList}>
                    {order.items.map((item, idx) => (
                      <Text key={idx} style={styles.pastItemText}>
                        &bull; {item.quantity}x {item.item_name}
                      </Text>
                    ))}
                  </View>

                  <RateOrderRow order={order} />

                  {order.status !== "cancelled" && (
                    <Pressable
                      style={styles.reorderBtn}
                      onPress={() => handleReorder(order)}
                    >
                      <RotateCcw size={12} color="#D9A51C" strokeWidth={2.5} />
                      <Text style={styles.reorderText}>Reorder to cart</Text>
                    </Pressable>
                  )}
                </View>
              ))
            )}
          </View>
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
  pulsingDotLive: { backgroundColor: "#4D8A35" },
  pulsingDotOffline: { backgroundColor: "#D9362B" },
  pulsingDotBusy: { backgroundColor: "#D9A51C" },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 100, gap: 16 },
  activeOrderCardFocused: {
    borderColor: "#D9A51C",
    borderWidth: 2,
  },
  retryPayBtn: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: "#FFF4DE",
    borderWidth: 1,
    borderColor: "#F0E0B8",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  retryPayText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#3A2018",
  },
  activeOrderCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 24,
    padding: 16,
  },
  activeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
    paddingBottom: 12,
  },
  activeBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  pulsingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#4D8A35",
  },
  activeBadgeText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#4D8A35",
    letterSpacing: 0.5,
  },
  orderNumberText: { fontSize: 16, fontWeight: "900", color: "#2B1A15" },
  etaContainer: { alignItems: "flex-end", gap: 4 },
  etaLabel: { fontSize: 10, color: "#806D63" },
  etaTime: { fontSize: 18, fontWeight: "900", color: "#D9A51C" },
  shareBtn: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  progressTrack: {
    height: 4,
    backgroundColor: "#E9DED5",
    borderRadius: 2,
    marginTop: 14,
    overflow: "hidden",
  },
  progressFill: {
    height: 4,
    backgroundColor: "#D9A51C",
    borderRadius: 2,
  },
  stepperContainer: { paddingVertical: 16 },
  stepRow: { flexDirection: "row", minHeight: 52 },
  stepLeft: { alignItems: "center", width: 32 },
  stepIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  stepIconCircleCompleted: { backgroundColor: "rgba(217, 165, 28, 0.2)" },
  stepIconCircleCurrent: { backgroundColor: "#3A2018" },
  stepLine: {
    width: 2,
    flex: 1,
    backgroundColor: "#E9DED5",
    marginVertical: 2,
  },
  stepLineCompleted: { backgroundColor: "#D9A51C" },
  stepInfo: { flex: 1, paddingLeft: 10, paddingTop: 3 },
  stepTitle: { fontSize: 12, fontWeight: "600", color: "#806D63" },
  stepTitleCompleted: { color: "#2B1A15" },
  stepTitleCurrent: { color: "#D9A51C", fontWeight: "800" },
  stepDesc: { fontSize: 10, color: "#806D63", marginTop: 1 },
  deliveryBlock: {
    backgroundColor: "#FFFCF7",
    borderWidth: 1,
    borderColor: "#E9DED5",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    gap: 6,
  },
  deliveryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  deliveryLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#2B1A15",
  },
  deliveryText: {
    fontSize: 11,
    color: "#806D63",
    lineHeight: 16,
  },
  mapsBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#F5EDE4",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 2,
  },
  mapsBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#3A2018",
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 10,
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
    letterSpacing: 0.2,
  },
  riderBlock: {
    backgroundColor: "#F8F1E8",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    gap: 2,
  },
  riderTitle: {
    fontSize: 10,
    fontWeight: "800",
    color: "#806D63",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  riderName: { fontSize: 14, fontWeight: "800", color: "#2B1A15" },
  riderPhone: { fontSize: 12, color: "#3A2018", fontWeight: "600" },
  riderHint: { fontSize: 11, color: "#806D63", marginTop: 4, lineHeight: 15 },
  riderHintSolo: {
    fontSize: 11,
    color: "#806D63",
    marginBottom: 10,
    lineHeight: 15,
  },
  activeItemsSummary: {
    backgroundColor: "#F5EDE4",
    padding: 12,
    borderRadius: 14,
    gap: 4,
  },
  summaryTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#806D63",
    marginBottom: 2,
  },
  summaryItemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  summaryItemText: { fontSize: 11, color: "#2B1A15" },
  summaryItemPrice: { fontSize: 11, fontWeight: "700", color: "#3A2018" },
  summaryTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E9DED5",
    paddingTop: 6,
    marginTop: 4,
  },
  summaryTotalLabel: { fontSize: 12, fontWeight: "800", color: "#2B1A15" },
  summaryTotalValue: { fontSize: 13, fontWeight: "900", color: "#3A2018" },
  noActiveCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    gap: 8,
    marginHorizontal: 0,
  },
  noActiveTitle: { fontSize: 15, fontWeight: "800", color: "#2B1A15" },
  noActiveSub: { fontSize: 11, color: "#806D63", textAlign: "center" },
  orderNowBtn: {
    backgroundColor: "#3A2018",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 6,
  },
  orderNowBtnText: { fontSize: 12, fontWeight: "800", color: "#FFFFFF" },
  pastSection: { marginTop: 6 },
  pastSectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#3A2018",
    marginBottom: 12,
  },
  pastEmpty: { fontSize: 12, color: "#806D63" },
  pastList: { gap: 10 },
  pastOrderCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 8,
  },
  pastHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pastOrderNum: { fontSize: 12, fontWeight: "800", color: "#2B1A15" },
  pastDate: { fontSize: 10, color: "#806D63", marginTop: 2 },
  deliveredBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(77, 138, 53, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  cancelledBadge: { backgroundColor: "rgba(217, 54, 43, 0.12)" },
  deliveredBadgeText: { fontSize: 10, fontWeight: "800", color: "#4D8A35" },
  cancelledBadgeText: { color: "#D9362B" },
  pastItemsList: { gap: 2 },
  pastItemText: { fontSize: 11, color: "#806D63" },
  reorderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "rgba(217, 165, 28, 0.12)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    marginTop: 4,
  },
  reorderText: { fontSize: 11, fontWeight: "700", color: "#D9A51C" },
  rateRow: {
    marginTop: 4,
    gap: 6,
  },
  rateLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#806D63",
  },
  rateStars: {
    flexDirection: "row",
    gap: 6,
  },
  ratedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  ratedText: {
    fontSize: 11,
    color: "#806D63",
    marginLeft: 4,
  },
});
