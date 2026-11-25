import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Gift, ChevronLeft, Sparkles, Star } from "lucide-react-native";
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
import { errorMessage, showAlert, showConfirm } from "@/stores/useAlertStore";
import type { LoyaltySummary } from "@/types";

export default function RewardsScreen() {
  const router = useRouter();
  const customer = useAuthStore((s) => s.customer);
  const [loyalty, setLoyalty] = useState<LoyaltySummary | null>(null);
  const [rewards, setRewards] = useState<LoyaltyReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<number | null>(null);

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
  const tier = loyalty?.loyalty_tier ?? customer?.tier ?? "Member";

  const handleRedeem = (reward: LoyaltyReward) => {
    if (points < reward.points_cost) {
      showAlert(
        `You need ${reward.points_cost} pts. You currently have ${points}.`,
        "Not enough points"
      );
      return;
    }
    showConfirm({
      title: "Confirm reward",
      message: `Redeem “${reward.title}” for ${reward.points_cost} points?`,
      confirmLabel: "Redeem",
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
            showAlert(
              result.message ||
                (result.order_number
                  ? `Redeemed! Order ${result.order_number} is ready for pickup.`
                  : "Reward redeemed."),
              "Rewards"
            );
            if (result.order_id) {
              router.push("/orders");
            }
          } catch (e) {
            showAlert(
              errorMessage(e, "Could not redeem that reward."),
              "Rewards"
            );
          } finally {
            setRedeemingId(null);
          }
        })();
      },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScreenTransition route="/rewards">
        <ScreenHeader
          title="Rewards"
          subtitle="Spend points on free meals"
          left={
            <Pressable
              style={styles.backBtn}
              onPress={() => router.back()}
              accessibilityLabel="Go back"
            >
              <ChevronLeft size={22} color="#3A2018" />
            </Pressable>
          }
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
              <View style={{ flex: 1 }}>
                <Text style={styles.balanceLabel}>{tier}</Text>
                <Text style={styles.balancePoints}>{points} points</Text>
              </View>
            </View>
            <Text style={styles.balanceHint}>
              Earn 1 point for every Rs. 100 spent on delivered orders. Redeem
              below for free meals and treats.
            </Text>
          </View>

          <Text style={styles.sectionTitle}>Available rewards</Text>

          {loading ? (
            <ActivityIndicator color="#3A2018" style={{ marginTop: 24 }} />
          ) : rewards.length === 0 ? (
            <View style={styles.emptyCard}>
              <Gift size={28} color="#806D63" />
              <Text style={styles.emptyTitle}>Rewards coming soon</Text>
              <Text style={styles.emptyBody}>
                This kitchen hasn’t published reward meals yet. Keep earning
                points — they’ll show up here.
              </Text>
            </View>
          ) : (
            rewards.map((reward) => {
              const canAfford = points >= reward.points_cost;
              const busy = redeemingId === reward.id;
              return (
                <View
                  key={reward.id}
                  style={[
                    styles.rewardCard,
                    !canAfford && styles.rewardCardLocked,
                  ]}
                >
                  <View style={styles.rewardMedia}>
                    {reward.image_url ? (
                      <Image
                        source={{ uri: reward.image_url }}
                        style={[
                          styles.rewardImage,
                          !canAfford && styles.rewardImageLocked,
                        ]}
                        resizeMode="cover"
                      />
                    ) : (
                      <View
                        style={[
                          styles.rewardImageFallback,
                          !canAfford && styles.rewardImageFallbackLocked,
                        ]}
                      >
                        <Sparkles
                          size={22}
                          color={canAfford ? "#D9A51C" : "#9A9590"}
                        />
                      </View>
                    )}
                  </View>
                  <View style={styles.rewardBody}>
                    <Text
                      style={[
                        styles.rewardTitle,
                        !canAfford && styles.rewardTextLocked,
                      ]}
                    >
                      {reward.title}
                    </Text>
                    {reward.description ? (
                      <Text
                        style={[
                          styles.rewardDesc,
                          !canAfford && styles.rewardTextLocked,
                        ]}
                        numberOfLines={2}
                      >
                        {reward.description}
                      </Text>
                    ) : reward.menu_item_name ? (
                      <Text
                        style={[
                          styles.rewardDesc,
                          !canAfford && styles.rewardTextLocked,
                        ]}
                        numberOfLines={1}
                      >
                        {reward.menu_item_name}
                        {reward.menu_item_price != null
                          ? ` · worth Rs. ${Number(reward.menu_item_price)}`
                          : ""}
                      </Text>
                    ) : null}
                    <View style={styles.rewardFooter}>
                      <Text
                        style={[
                          styles.rewardCost,
                          !canAfford && styles.rewardCostLocked,
                        ]}
                      >
                        {reward.points_cost} pts
                      </Text>
                      <Pressable
                        style={[
                          styles.redeemBtn,
                          (!canAfford || busy) && styles.redeemBtnDisabled,
                        ]}
                        disabled={!canAfford || busy}
                        onPress={() => handleRedeem(reward)}
                      >
                        {busy ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <Text style={styles.redeemBtnText}>
                            {canAfford ? "Redeem" : "Need more"}
                          </Text>
                        )}
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </ScreenTransition>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFCF7" },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: { flex: 1 },
  scrollContent: {
    padding: 16,
    paddingBottom: 110,
    gap: 12,
  },
  balanceCard: {
    backgroundColor: "#3A2018",
    borderRadius: 22,
    padding: 16,
    gap: 10,
  },
  balanceTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  balanceIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "rgba(217,165,28,0.18)",
    alignItems: "center",
    justifyContent: "center",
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
    marginTop: 6,
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#2B1A15",
  },
  emptyBody: {
    fontSize: 12,
    lineHeight: 17,
    color: "#806D63",
    textAlign: "center",
  },
  rewardCard: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E9DED5",
    overflow: "hidden",
  },
  rewardCardLocked: {
    backgroundColor: "#F3F1EF",
    borderColor: "#D8D4D0",
    opacity: 0.9,
  },
  rewardMedia: { width: 96 },
  rewardImage: { width: 96, height: "100%", minHeight: 108 },
  rewardImageLocked: {
    opacity: 0.45,
  },
  rewardImageFallback: {
    width: 96,
    minHeight: 108,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
  },
  rewardImageFallbackLocked: {
    backgroundColor: "#E8E6E4",
  },
  rewardBody: {
    flex: 1,
    padding: 12,
    gap: 4,
    justifyContent: "center",
  },
  rewardTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#2B1A15",
  },
  rewardDesc: {
    fontSize: 11,
    color: "#806D63",
    lineHeight: 15,
  },
  rewardTextLocked: {
    color: "#9A9590",
  },
  rewardFooter: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rewardCost: {
    fontSize: 13,
    fontWeight: "900",
    color: "#D9A51C",
  },
  rewardCostLocked: {
    color: "#9A9590",
  },
  redeemBtn: {
    backgroundColor: "#3A2018",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 88,
    alignItems: "center",
  },
  redeemBtnDisabled: {
    backgroundColor: "#9A9590",
    opacity: 1,
  },
  redeemBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
});
