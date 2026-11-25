import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Image,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Gift, ChevronRight, Plus, Star, X } from "lucide-react-native";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenTransition } from "@/components/ScreenTransition";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import {
  fetchLoyalty,
  fetchLoyaltyRewards,
  redeemLoyaltyReward,
  type LoyaltyReward,
} from "@/lib/api";
import { useAuthStore } from "@/stores/useAuthStore";
import { useCartStore } from "@/stores/useCartStore";
import { errorMessage, showAlert, showConfirm } from "@/stores/useAlertStore";
import type { LoyaltySummary, MenuItem } from "@/types";

function rewardName(reward: LoyaltyReward): string {
  const title = reward.title?.trim();
  const item = reward.menu_item_name?.trim();
  return title || item || "Reward";
}

function rewardMeta(reward: LoyaltyReward): string | null {
  const name = rewardName(reward).toLowerCase();
  const item = reward.menu_item_name?.trim();
  const price =
    reward.menu_item_price != null &&
    Number.isFinite(Number(reward.menu_item_price))
      ? `Rs. ${Number(reward.menu_item_price)}`
      : null;

  if (item && item.toLowerCase() !== name) {
    return price ? `${item} · ${price}` : item;
  }
  return price;
}

function cleanDescription(reward: LoyaltyReward): string | null {
  const raw = reward.description?.trim();
  if (!raw) return null;
  const name = rewardName(reward).toLowerCase();
  if (raw.toLowerCase() === name) return null;
  // Skip noisy dumps — keep a short friendly blurb.
  if (raw.length > 280) return `${raw.slice(0, 277).trim()}…`;
  return raw;
}

function rewardAsMenuItem(reward: LoyaltyReward): MenuItem | null {
  if (reward.menu_item_id == null) return null;
  return {
    id: reward.menu_item_id,
    category_id: 0,
    name: reward.menu_item_name?.trim() || rewardName(reward),
    description: reward.description?.trim() || "",
    price: 0,
    image_url: reward.image_url || "",
    is_available: true,
    is_featured: false,
    prep_time_minutes: 0,
    modifiers: [],
  };
}

export default function RewardsScreen() {
  const router = useRouter();
  const customer = useAuthStore((s) => s.customer);
  const addRewardItem = useCartStore((s) => s.addRewardItem);
  const reservedPoints = useCartStore((s) => s.getRewardPointsReserved());
  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<number | null>(null);
  const [selected, setSelected] = useState<LoyaltyReward | null>(null);

  const load = useCallback(async () => {
    if (!customer) {
      setLoyalty(null);
      setRewards([]);
      return;
    }
    const [loy, list] = await Promise.all([
      fetchLoyalty().catch(() => null),
      fetchLoyaltyRewards().catch(() => [] as LoyaltyReward[]),
    ]);
    if (loy) setLoyalty(loy);
    setRewards(list);
  }, [customer]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        await load();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const onPullRefresh = useCallback(async () => {
    await load();
  }, [load]);
  const { refreshControlProps } = usePullToRefresh(onPullRefresh);

  const points = loyalty?.loyalty_points ?? customer?.loyalty_points ?? 0;
  const availablePoints = Math.max(0, points - reservedPoints);
  const tier = loyalty?.loyalty_tier ?? customer?.tier ?? "Member";

  const sortedRewards = useMemo(() => {
    return [...rewards].sort((a, b) => {
      const aOk = availablePoints >= a.points_cost ? 0 : 1;
      const bOk = availablePoints >= b.points_cost ? 0 : 1;
      if (aOk !== bOk) return aOk - bOk;
      return a.points_cost - b.points_cost;
    });
  }, [rewards, availablePoints]);

  const closeDetail = () => setSelected(null);

  const handleQuickAdd = (reward: LoyaltyReward) => {
    const name = rewardName(reward);
    const menuItem = rewardAsMenuItem(reward);
    if (!menuItem) {
      showAlert(
        "This reward isn’t linked to a menu item yet. Ask the restaurant to set one up.",
        "Rewards"
      );
      return;
    }
    if (availablePoints < reward.points_cost) {
      showAlert(
        `You’re ${reward.points_cost - availablePoints} points away from “${name}”. Keep ordering and you’ll get there.`,
        "Almost there"
      );
      return;
    }
    addRewardItem({
      menuItem,
      rewardId: reward.id,
      pointsCost: reward.points_cost,
      title: name,
    });
    closeDetail();
    showAlert(
      `“${name}” is in your cart — free with ${reward.points_cost} points when you place the order.`,
      "Added"
    );
  };

  /** In-store perk only (no menu item) — points deduct immediately. */
  const handleClaimInStore = (reward: LoyaltyReward) => {
    const name = rewardName(reward);
    if (reward.menu_item_id != null) {
      handleQuickAdd(reward);
      return;
    }
    if (availablePoints < reward.points_cost) {
      showAlert(
        `You’re ${reward.points_cost - availablePoints} points away from “${name}”. Keep ordering and you’ll get there.`,
        "Almost there"
      );
      return;
    }
    showConfirm({
      title: "Claim in store?",
      message: `This takes ${reward.points_cost} points off now. Show your phone to staff for “${name}”.`,
      confirmLabel: "Claim now",
      onConfirm: () => {
        void (async () => {
          setRedeemingId(reward.id);
          try {
            const result = await redeemLoyaltyReward(reward.id);
            setLoyalty((prev) =>
              prev
                ? { ...prev, loyalty_points: result.loyalty_points }
                : prev
            );
            closeDetail();
            showAlert(
              result.message ||
                `Claimed “${name}”. Show this screen to staff.`,
              "Claimed"
            );
            if (result.order_id) {
              router.push("/orders");
            }
          } catch (e) {
            showAlert(
              errorMessage(e, "Couldn’t claim that one. Try again in a moment."),
              "Rewards"
            );
          } finally {
            setRedeemingId(null);
          }
        })();
      },
    });
  };

  const detail = selected;
  const detailCanAfford = detail
    ? availablePoints >= detail.points_cost
    : false;
  const detailShortfall = detail
    ? Math.max(0, detail.points_cost - availablePoints)
    : 0;
  const detailBusy = detail ? redeemingId === detail.id : false;
  const detailHasMenu = detail ? detail.menu_item_id != null : false;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenTransition route="/rewards">
        <ScreenHeader
          title="Rewards"
          subtitle="Free meals for your points"
          showBack
          backFallbackHref="/profile"
        />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl {...refreshControlProps} />}
        >
          <View style={styles.balanceCard}>
            <View style={styles.balanceTop}>
              <View style={styles.balanceIcon}>
                <Star size={18} color="#D9A51C" fill="#D9A51C" />
              </View>
              <View style={styles.balanceCopy}>
                <Text style={styles.balanceLabel}>{tier}</Text>
                <Text style={styles.balancePoints}>{points} points</Text>
              </View>
            </View>
            <Text style={styles.balanceHint}>
              Earn 1 point per Rs. 100. Menu treats go in your cart (points
              come off at checkout). In-store perks claim immediately.
              {reservedPoints > 0
                ? ` ${reservedPoints} pts reserved in your cart.`
                : ""}
            </Text>
          </View>

          <Text style={styles.sectionTitle}>Pick a treat</Text>

          {loading ? (
            <ActivityIndicator color="#3A2018" style={{ marginTop: 20 }} />
          ) : sortedRewards.length === 0 ? (
            <View style={styles.empty}>
              <Gift size={22} color="#806D63" />
              <Text style={styles.emptyTitle}>Nothing here yet</Text>
              <Text style={styles.emptyBody}>
                Keep ordering — tasty rewards will show up soon.
              </Text>
            </View>
          ) : (
            <View style={styles.list}>
              {sortedRewards.map((reward) => {
                const name = rewardName(reward);
                const meta = rewardMeta(reward);
                const canQuickAdd =
                  reward.menu_item_id != null &&
                  availablePoints >= reward.points_cost;

                return (
                  <Pressable
                    key={reward.id}
                    style={styles.row}
                    onPress={() => setSelected(reward)}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${name}`}
                  >
                    {reward.image_url ? (
                      <Image
                        source={{ uri: reward.image_url }}
                        style={styles.thumb}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={[styles.thumb, styles.thumbFallback]}>
                        <Gift size={18} color="#8A5A28" />
                      </View>
                    )}

                    <View style={styles.rowCopy}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {name}
                      </Text>
                      {meta ? (
                        <Text style={styles.rowMeta} numberOfLines={1}>
                          {meta}
                        </Text>
                      ) : null}
                      <Text style={styles.rowCost}>
                        {reward.points_cost} pts
                      </Text>
                    </View>

                    {canQuickAdd ? (
                      <Pressable
                        style={styles.quickAdd}
                        onPress={(e) => {
                          e.stopPropagation?.();
                          handleQuickAdd(reward);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${name} to cart`}
                        hitSlop={6}
                      >
                        <Plus size={16} color="#FFFFFF" />
                      </Pressable>
                    ) : (
                      <ChevronRight size={18} color="#806D63" />
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        <Modal
          visible={detail != null}
          transparent
          animationType="slide"
          onRequestClose={closeDetail}
        >
          <View style={styles.sheetOverlay}>
            <Pressable style={styles.sheetBackdrop} onPress={closeDetail} />
            {detail ? (
              <View style={styles.sheet}>
                <View style={styles.sheetHandle} />
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle} numberOfLines={2}>
                    {rewardName(detail)}
                  </Text>
                  <Pressable onPress={closeDetail} hitSlop={8}>
                    <X size={20} color="#3A2018" />
                  </Pressable>
                </View>

                <ScrollView
                  style={styles.sheetScroll}
                  contentContainerStyle={styles.sheetScrollContent}
                  showsVerticalScrollIndicator={false}
                >
                  {detail.image_url ? (
                    <Image
                      source={{ uri: detail.image_url }}
                      style={styles.sheetImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.sheetImageFallback}>
                      <Gift size={28} color="#8A5A28" />
                    </View>
                  )}

                  <View style={styles.sheetPtsPill}>
                    <Star size={14} color="#D9A51C" fill="#D9A51C" />
                    <Text style={styles.sheetPtsText}>
                      {detail.points_cost} points
                    </Text>
                  </View>

                  {rewardMeta(detail) ? (
                    <Text style={styles.sheetMeta}>{rewardMeta(detail)}</Text>
                  ) : null}

                  {cleanDescription(detail) ? (
                    <Text style={styles.sheetDesc}>
                      {cleanDescription(detail)}
                    </Text>
                  ) : (
                    <Text style={styles.sheetDesc}>
                      A free treat from the kitchen — redeem with your points
                      and pick it up in-store.
                    </Text>
                  )}

                  <Text style={styles.sheetBalance}>
                    You have {availablePoints} pts ready
                    {reservedPoints > 0 ? ` (${reservedPoints} in cart)` : ""}
                    {!detailCanAfford
                      ? ` · ${detailShortfall} more to go`
                      : detailHasMenu
                        ? " · add to cart"
                        : " · claim in store"}
                  </Text>
                </ScrollView>

                <View style={styles.sheetFooter}>
                  {detailCanAfford && detailHasMenu ? (
                    <View style={{ gap: 8 }}>
                      <Pressable
                        style={styles.sheetPrimary}
                        onPress={() => handleQuickAdd(detail)}
                      >
                        <Text style={styles.sheetPrimaryText}>
                          Add to cart · {detail.points_cost} pts at checkout
                        </Text>
                      </Pressable>
                      <Text style={styles.sheetHint}>
                        Cart path — points come off only when you place the
                        order.
                      </Text>
                    </View>
                  ) : detailCanAfford ? (
                    <View style={{ gap: 8 }}>
                      <Pressable
                        style={[
                          styles.sheetPrimary,
                          detailBusy && styles.sheetPrimaryBusy,
                        ]}
                        disabled={detailBusy}
                        onPress={() => handleClaimInStore(detail)}
                      >
                        {detailBusy ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text style={styles.sheetPrimaryText}>
                            Claim in store · {detail.points_cost} pts now
                          </Text>
                        )}
                      </Pressable>
                      <Text style={styles.sheetHint}>
                        In-store perk — points come off immediately (not a cart
                        item).
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.sheetSoft}>
                      <Text style={styles.sheetSoftTitle}>
                        Keep earning — almost yours
                      </Text>
                      <Text style={styles.sheetSoftBody}>
                        Order a little more and you’ll unlock this for{" "}
                        {detail.points_cost} points.
                      </Text>
                      <Pressable
                        style={styles.sheetSecondary}
                        onPress={() => {
                          closeDetail();
                          router.push("/menu");
                        }}
                      >
                        <Text style={styles.sheetSecondaryText}>
                          Browse menu
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
            ) : null}
          </View>
        </Modal>
      </ScreenTransition>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFCF7" },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 110,
    gap: 14,
  },
  balanceCard: {
    backgroundColor: "#3A2018",
    borderRadius: 22,
    padding: 16,
    gap: 10,
  },
  balanceTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  balanceIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "rgba(217,165,28,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  balanceCopy: {
    flex: 1,
    minWidth: 0,
  },
  balanceLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "rgba(255,252,247,0.7)",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  balancePoints: {
    fontSize: 26,
    fontWeight: "900",
    color: "#FFFCF7",
    marginTop: 2,
  },
  balanceHint: {
    fontSize: 12,
    lineHeight: 17,
    color: "rgba(255,252,247,0.62)",
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#2B1A15",
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
  },
  thumbFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
  },
  rowMeta: {
    fontSize: 11,
    fontWeight: "600",
    color: "#806D63",
  },
  rowCost: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "800",
    color: "#8A5A28",
  },
  quickAdd: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#3A2018",
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
  },
  emptyBody: {
    fontSize: 12,
    lineHeight: 17,
    color: "#806D63",
    textAlign: "center",
  },
  sheetOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(43, 26, 21, 0.35)",
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    backgroundColor: "#FFFCF7",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: "88%",
    borderWidth: 1,
    borderColor: "#E9DED5",
    paddingBottom: 20,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E9DED5",
    marginTop: 10,
    marginBottom: 4,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  sheetTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: "900",
    color: "#2B1A15",
    letterSpacing: -0.3,
  },
  sheetScroll: {
    maxHeight: 420,
  },
  sheetScrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 10,
  },
  sheetImage: {
    width: "100%",
    height: 180,
    borderRadius: 18,
    backgroundColor: "#F5EDE4",
  },
  sheetImageFallback: {
    width: "100%",
    height: 140,
    borderRadius: 18,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetPtsPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FFF8EC",
    borderWidth: 1,
    borderColor: "#F0E0B8",
  },
  sheetPtsText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#8A5A28",
  },
  sheetMeta: {
    fontSize: 13,
    fontWeight: "600",
    color: "#806D63",
  },
  sheetDesc: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "500",
    color: "#3A2018",
  },
  sheetBalance: {
    fontSize: 12,
    fontWeight: "700",
    color: "#806D63",
    marginTop: 2,
  },
  sheetHint: {
    fontSize: 11,
    fontWeight: "600",
    color: "#806D63",
    textAlign: "center",
  },
  sheetFooter: {
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  sheetPrimary: {
    backgroundColor: "#3A2018",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  sheetPrimaryBusy: {
    opacity: 0.8,
  },
  sheetPrimaryText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  sheetSoft: {
    backgroundColor: "#F8F1EA",
    borderRadius: 16,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  sheetSoftTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
  },
  sheetSoftBody: {
    fontSize: 12,
    lineHeight: 17,
    color: "#806D63",
    marginBottom: 4,
  },
  sheetSecondary: {
    marginTop: 4,
    alignSelf: "flex-start",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#3A2018",
  },
  sheetSecondaryText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
});
