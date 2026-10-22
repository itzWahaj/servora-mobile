import React from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Linking,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Clock,
  CheckCircle2,
  ChefHat,
  PackageCheck,
  Truck,
  Phone,
  RotateCcw,
} from "lucide-react-native";
import { useOrderStore } from "@/stores/useOrderStore";
import { OrderStatus } from "@/types";

export default function OrdersScreen() {
  const router = useRouter();
  const activeOrder = useOrderStore((s) => s.activeOrder);
  const pastOrders = useOrderStore((s) => s.pastOrders);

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
      desc: "Packaged hot for delivery",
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
      title: "Delivered",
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

  const currentStepIdx = activeOrder ? getStepIndex(activeOrder.status) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Order Tracking & History</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Active Order Card */}
        {activeOrder ? (
          <View style={styles.activeOrderCard}>
            <View style={styles.activeHeader}>
              <View>
                <View style={styles.activeBadgeRow}>
                  <View style={styles.pulsingDot} />
                  <Text style={styles.activeBadgeText}>LIVE ORDER IN PROGRESS</Text>
                </View>
                <Text style={styles.orderNumberText}>
                  {activeOrder.order_number}
                </Text>
              </View>

              <View style={styles.etaContainer}>
                <Text style={styles.etaLabel}>Estimated Arrival</Text>
                <Text style={styles.etaTime}>{activeOrder.estimated_delivery}</Text>
              </View>
            </View>

            {/* Stepper */}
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

            {/* Rider Information Box */}
            {activeOrder.rider && (
              <View style={styles.riderBox}>
                <View>
                  <Text style={styles.riderLabel}>Assigned Courier</Text>
                  <Text style={styles.riderName}>{activeOrder.rider.name}</Text>
                </View>
                <Pressable
                  style={styles.callRiderBtn}
                  onPress={() => Linking.openURL(`tel:${activeOrder.rider?.phone}`)}
                >
                  <Phone size={14} color="#FFFFFF" strokeWidth={2.5} />
                  <Text style={styles.callRiderText}>Call Courier</Text>
                </Pressable>
              </View>
            )}

            {/* Items Summary */}
            <View style={styles.activeItemsSummary}>
              <Text style={styles.summaryTitle}>Ordered Items:</Text>
              {activeOrder.items.map((item, i) => (
                <View key={i} style={styles.summaryItemRow}>
                  <Text style={styles.summaryItemText}>
                    {item.quantity}x {item.item_name}
                  </Text>
                  <Text style={styles.summaryItemPrice}>
                    Rs. {item.total_price}
                  </Text>
                </View>
              ))}
              <View style={styles.summaryTotalRow}>
                <Text style={styles.summaryTotalLabel}>Total Paid:</Text>
                <Text style={styles.summaryTotalValue}>
                  Rs. {activeOrder.total}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.noActiveCard}>
            <Clock size={32} color="#D9A51C" />
            <Text style={styles.noActiveTitle}>No Active Orders</Text>
            <Text style={styles.noActiveSub}>
              {"You don't have any orders currently in transit."}
            </Text>
            <Pressable
              style={styles.orderNowBtn}
              onPress={() => router.push("/menu")}
            >
              <Text style={styles.orderNowBtnText}>Browse Menu</Text>
            </Pressable>
          </View>
        )}

        {/* Past Orders Section */}
        <View style={styles.pastSection}>
          <Text style={styles.pastSectionTitle}>Past Orders & Receipts</Text>

          <View style={styles.pastList}>
            {pastOrders.map((order) => (
              <View key={order.id} style={styles.pastOrderCard}>
                <View style={styles.pastHeader}>
                  <View>
                    <Text style={styles.pastOrderNum}>
                      {order.order_number} &bull; {order.restaurant_name}
                    </Text>
                    <Text style={styles.pastDate}>
                      Delivered &bull; Rs. {order.total}
                    </Text>
                  </View>
                  <View style={styles.deliveredBadge}>
                    <CheckCircle2 size={12} color="#4D8A35" />
                    <Text style={styles.deliveredBadgeText}>Delivered</Text>
                  </View>
                </View>

                <View style={styles.pastItemsList}>
                  {order.items.map((item, idx) => (
                    <Text key={idx} style={styles.pastItemText}>
                      &bull; {item.quantity}x {item.item_name}
                    </Text>
                  ))}
                </View>

                <Pressable
                  style={styles.reorderBtn}
                  onPress={() => router.push("/menu")}
                >
                  <RotateCcw size={12} color="#D9A51C" strokeWidth={2.5} />
                  <Text style={styles.reorderText}>Reorder Items</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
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
    gap: 16,
  },
  activeOrderCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 24,
    padding: 16,
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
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
  orderNumberText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#2B1A15",
  },
  etaContainer: {
    alignItems: "flex-end",
  },
  etaLabel: {
    fontSize: 10,
    color: "#806D63",
  },
  etaTime: {
    fontSize: 14,
    fontWeight: "900",
    color: "#D9A51C",
    marginTop: 2,
  },
  stepperContainer: {
    paddingVertical: 16,
  },
  stepRow: {
    flexDirection: "row",
    minHeight: 52,
  },
  stepLeft: {
    alignItems: "center",
    width: 32,
  },
  stepIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  stepIconCircleCompleted: {
    backgroundColor: "rgba(217, 165, 28, 0.2)",
  },
  stepIconCircleCurrent: {
    backgroundColor: "#3A2018",
  },
  stepLine: {
    width: 2,
    flex: 1,
    backgroundColor: "#E9DED5",
    marginVertical: 2,
  },
  stepLineCompleted: {
    backgroundColor: "#D9A51C",
  },
  stepInfo: {
    flex: 1,
    paddingLeft: 10,
    paddingTop: 3,
  },
  stepTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#806D63",
  },
  stepTitleCompleted: {
    color: "#2B1A15",
  },
  stepTitleCurrent: {
    color: "#D9A51C",
    fontWeight: "800",
  },
  stepDesc: {
    fontSize: 10,
    color: "#806D63",
    marginTop: 1,
  },
  riderBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F5EDE4",
    padding: 12,
    borderRadius: 16,
    marginTop: 4,
    marginBottom: 12,
  },
  riderLabel: {
    fontSize: 10,
    color: "#806D63",
  },
  riderName: {
    fontSize: 12,
    fontWeight: "800",
    color: "#2B1A15",
    marginTop: 2,
  },
  callRiderBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#3A2018",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  callRiderText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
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
  summaryItemText: {
    fontSize: 11,
    color: "#2B1A15",
  },
  summaryItemPrice: {
    fontSize: 11,
    fontWeight: "700",
    color: "#3A2018",
  },
  summaryTotalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E9DED5",
    paddingTop: 6,
    marginTop: 4,
  },
  summaryTotalLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#2B1A15",
  },
  summaryTotalValue: {
    fontSize: 13,
    fontWeight: "900",
    color: "#3A2018",
  },
  noActiveCard: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E9DED5",
    borderWidth: 1,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  noActiveTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#2B1A15",
  },
  noActiveSub: {
    fontSize: 11,
    color: "#806D63",
    textAlign: "center",
  },
  orderNowBtn: {
    backgroundColor: "#3A2018",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 6,
  },
  orderNowBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  pastSection: {
    marginTop: 6,
  },
  pastSectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#3A2018",
    marginBottom: 12,
  },
  pastList: {
    gap: 10,
  },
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
  pastOrderNum: {
    fontSize: 12,
    fontWeight: "800",
    color: "#2B1A15",
  },
  pastDate: {
    fontSize: 10,
    color: "#806D63",
    marginTop: 2,
  },
  deliveredBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(77, 138, 53, 0.15)",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  deliveredBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#4D8A35",
  },
  pastItemsList: {
    gap: 2,
  },
  pastItemText: {
    fontSize: 11,
    color: "#806D63",
  },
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
  reorderText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#D9A51C",
  },
});
