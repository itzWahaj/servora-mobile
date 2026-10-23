import React, { useCallback, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Share,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Clock,
  CheckCircle2,
  ChefHat,
  PackageCheck,
  Truck,
  RotateCcw,
  Share2,
  Star,
} from "lucide-react-native";
import { useOrderStore } from "@/stores/useOrderStore";
import { useAuthStore } from "@/stores/useAuthStore";
import { useMenuStore } from "@/stores/useMenuStore";
import { useEtaCountdown } from "@/hooks/useEtaCountdown";
import { OrderStatus, CustomerOrder } from "@/types";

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
                  alert(e instanceof Error ? e.message : "Could not save rating")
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

function ActiveOrderCard({ order }: { order: CustomerOrder }) {
  const eta = useEtaCountdown(order);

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

  const shareOrder = () => {
    void Share.share({
      message: `Tracking my Foodie's Lounge order ${order.order_number} — status: ${order.status.replace(/_/g, " ")}. ETA ${eta.label}.`,
    });
  };

  return (
    <View style={styles.activeOrderCard}>
      <View style={styles.activeHeader}>
        <View>
          <View style={styles.activeBadgeRow}>
            <View style={styles.pulsingDot} />
            <Text style={styles.activeBadgeText}>
              LIVE · {order.order_type === "pickup" ? "PICKUP" : "DELIVERY"}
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
  const customer = useAuthStore((s) => s.customer);
  const activeOrder = useOrderStore((s) => s.activeOrder);
  const pastOrders = useOrderStore((s) => s.pastOrders);
  const isLoading = useOrderStore((s) => s.isLoading);
  const fetchMyOrders = useOrderStore((s) => s.fetchMyOrders);
  const pollActiveOrder = useOrderStore((s) => s.pollActiveOrder);
  const reorderToCart = useOrderStore((s) => s.reorderToCart);
  const fetchMenu = useMenuStore((s) => s.fetchMenu);

  useFocusEffect(
    useCallback(() => {
      if (customer) {
        void fetchMyOrders({ force: true });
        void fetchMenu();
      }
    }, [customer, fetchMyOrders, fetchMenu])
  );

  useEffect(() => {
    if (!customer || !activeOrder) return;
    const id = setInterval(() => {
      void pollActiveOrder();
    }, 10_000);
    return () => clearInterval(id);
  }, [customer, activeOrder?.id, activeOrder?.status, pollActiveOrder]);

  const handleReorder = (order: CustomerOrder) => {
    const n = reorderToCart(order);
    if (n === 0) {
      alert("Those items are unavailable right now. Browse the menu instead.");
      router.push("/menu");
      return;
    }
    alert(`Added ${n} item${n === 1 ? "" : "s"} to your cart.`);
    router.push("/cart");
  };

  if (!customer) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Order Tracking & History</Text>
        </View>
        <View style={styles.noActiveCard}>
          <Clock size={32} color="#D9A51C" />
          <Text style={styles.noActiveTitle}>Sign in to track orders</Text>
          <Text style={styles.noActiveSub}>
            Live kitchen updates, countdown ETA, and one-tap reorder live here.
          </Text>
          <Pressable
            style={styles.orderNowBtn}
            onPress={() => router.push("/profile")}
          >
            <Text style={styles.orderNowBtnText}>Go to Profile</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Order Tracking & History</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => fetchMyOrders({ force: true })}
            tintColor="#3A2018"
          />
        }
      >
        {isLoading && !activeOrder && pastOrders.length === 0 ? (
          <ActivityIndicator color="#3A2018" style={{ marginVertical: 24 }} />
        ) : null}

        {activeOrder ? (
          <ActiveOrderCard order={activeOrder} />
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
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFCF7" },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E9DED5",
  },
  headerTitle: { fontSize: 18, fontWeight: "900", color: "#3A2018" },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 110, gap: 16 },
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
