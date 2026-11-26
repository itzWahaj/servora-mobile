import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
} from "react-native";
import { TicketPercent, Copy, Sparkles } from "lucide-react-native";
import {
  fetchLiveVouchers,
  formatVoucherOffer,
  type LiveVoucher,
} from "@/lib/api";
import { showAlert } from "@/stores/useAlertStore";
import { useAuthStore } from "@/stores/useAuthStore";

type Props = {
  /** Prefill cart voucher field when a chip is tapped */
  onSelectCode?: (code: string) => void;
  /** Compact strip for headers / cart */
  compact?: boolean;
  /** Reload when parent pulls to refresh */
  refreshKey?: number;
};

function voucherAudience(email?: string | null): "guest" | "customer" {
  const value = (email || "").trim().toLowerCase();
  if (
    !value ||
    value.endsWith("@guest.local") ||
    value.endsWith("@guest.foodieslounge.local") ||
    value.startsWith("guest_")
  ) {
    return "guest";
  }
  return "customer";
}

function applyCode(
  voucher: LiveVoucher,
  onSelectCode?: (code: string) => void
) {
  onSelectCode?.(voucher.code);
  showAlert(
    voucher.description?.trim() ||
      `${voucher.code} — ${formatVoucherOffer(voucher)}. Apply at checkout.`,
    "Promo copied"
  );
}

export function LiveVoucherBanner({
  onSelectCode,
  compact = false,
  refreshKey = 0,
}: Props) {
  const customerEmail = useAuthStore((s) => s.customer?.email);
  const [vouchers, setVouchers] = useState<LiveVoucher[]>([]);

  const load = useCallback(async () => {
    const list = await fetchLiveVouchers(voucherAudience(customerEmail));
    setVouchers(list);
  }, [customerEmail]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (vouchers.length === 0) return null;

  const featured = vouchers[0];
  const offerLine =
    featured.description?.trim() || formatVoucherOffer(featured);
  const minLine =
    featured.min_subtotal > 0
      ? `Min order Rs. ${featured.min_subtotal}`
      : null;

  if (compact) {
    return (
      <View style={styles.compactWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {vouchers.map((v) => (
            <Pressable
              key={v.id}
              style={({ pressed }) => [
                styles.chip,
                pressed && styles.chipPressed,
              ]}
              onPress={() => applyCode(v, onSelectCode)}
              accessibilityRole="button"
              accessibilityLabel={`Promo ${v.code}`}
            >
              <TicketPercent size={12} color="#D9A51C" />
              <Text style={styles.chipCode}>{v.code}</Text>
              <Text style={styles.chipOffer}>{formatVoucherOffer(v)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        style={({ pressed }) => [
          styles.banner,
          pressed && styles.bannerPressed,
        ]}
        onPress={() => applyCode(featured, onSelectCode)}
        accessibilityRole="button"
        accessibilityLabel={`Live offer ${featured.code}`}
      >
        <View style={styles.accentRail} />

        {/* Ticket notches */}
        <View style={[styles.notch, styles.notchTop]} />
        <View style={[styles.notch, styles.notchBottom]} />

        <View style={styles.bannerInner}>
          <View style={styles.bannerTop}>
            <View style={styles.livePill}>
              <Sparkles size={10} color="#3A2018" />
              <Text style={styles.livePillText}>Live offer</Text>
            </View>
            <View style={styles.iconBadge}>
              <TicketPercent size={16} color="#D9A51C" />
            </View>
          </View>

          <Text style={styles.bannerTitle} numberOfLines={1}>
            Use code{" "}
            <Text style={styles.bannerCode}>{featured.code}</Text>
          </Text>

          <Text style={styles.bannerSub} numberOfLines={2}>
            {offerLine}
            {minLine ? ` · ${minLine}` : ""}
          </Text>

          <View style={styles.bannerFooter}>
            <View style={styles.codeStub}>
              <Text style={styles.codeStubLabel}>CODE</Text>
              <Text style={styles.codeStubValue}>{featured.code}</Text>
            </View>
            <View style={styles.copyBtn}>
              <Copy size={13} color="#3A2018" strokeWidth={2.5} />
              <Text style={styles.copyBtnText}>Copy</Text>
            </View>
          </View>

          {vouchers.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.moreRow}
              style={styles.moreScroll}
              onStartShouldSetResponder={() => true}
            >
              {vouchers.slice(1).map((v) => (
                <Pressable
                  key={v.id}
                  style={styles.moreChip}
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    applyCode(v, onSelectCode);
                  }}
                >
                  <Text style={styles.moreChipCode}>{v.code}</Text>
                  <Text style={styles.moreChipOffer}>
                    {formatVoucherOffer(v)}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 16,
    marginTop: 12,
  },
  banner: {
    position: "relative",
    borderRadius: 22,
    backgroundColor: "#2B1A15",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(217,165,28,0.28)",
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
  },
  bannerPressed: {
    opacity: 0.94,
    transform: [{ scale: 0.99 }],
  },
  accentRail: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: "#D9A51C",
  },
  notch: {
    position: "absolute",
    right: 78,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#FFFCF7",
    zIndex: 2,
  },
  notchTop: {
    top: -8,
  },
  notchBottom: {
    bottom: -8,
  },
  bannerInner: {
    paddingLeft: 18,
    paddingRight: 14,
    paddingTop: 14,
    paddingBottom: 14,
  },
  bannerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#D9A51C",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  livePillText: {
    fontSize: 10,
    fontWeight: "900",
    color: "#3A2018",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: "rgba(217,165,28,0.16)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(217,165,28,0.28)",
  },
  bannerTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFFCF7",
    letterSpacing: -0.2,
  },
  bannerCode: {
    color: "#D9A51C",
    fontWeight: "900",
  },
  bannerSub: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: "rgba(255,252,247,0.72)",
    fontWeight: "500",
  },
  bannerFooter: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  codeStub: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(217,165,28,0.45)",
    backgroundColor: "rgba(217,165,28,0.08)",
  },
  codeStubLabel: {
    fontSize: 9,
    fontWeight: "800",
    color: "rgba(255,252,247,0.45)",
    letterSpacing: 0.8,
  },
  codeStubValue: {
    fontSize: 13,
    fontWeight: "900",
    color: "#D9A51C",
    letterSpacing: 0.6,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#3A2018",
  },
  moreScroll: {
    marginTop: 10,
  },
  moreRow: {
    flexDirection: "row",
    gap: 8,
    paddingRight: 4,
  },
  moreChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,252,247,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,252,247,0.12)",
  },
  moreChipCode: {
    fontSize: 11,
    fontWeight: "900",
    color: "#D9A51C",
  },
  moreChipOffer: {
    fontSize: 10,
    fontWeight: "600",
    color: "rgba(255,252,247,0.65)",
  },
  compactWrap: {
    marginTop: 4,
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
    paddingRight: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F5EDE4",
    borderWidth: 1,
    borderColor: "#E9DED5",
  },
  chipPressed: {
    opacity: 0.85,
  },
  chipCode: {
    fontSize: 11,
    fontWeight: "900",
    color: "#3A2018",
    letterSpacing: 0.3,
  },
  chipOffer: {
    fontSize: 10,
    fontWeight: "700",
    color: "#806D63",
  },
});
