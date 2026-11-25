import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
} from "react-native";
import { TicketPercent, Copy } from "lucide-react-native";
import {
  fetchLiveVouchers,
  formatVoucherOffer,
  type LiveVoucher,
} from "@/lib/api";
import { showAlert } from "@/stores/useAlertStore";

type Props = {
  /** Prefill cart voucher field when a chip is tapped */
  onSelectCode?: (code: string) => void;
  /** Compact strip for headers / cart */
  compact?: boolean;
  /** Reload when parent pulls to refresh */
  refreshKey?: number;
};

export function LiveVoucherBanner({
  onSelectCode,
  compact = false,
  refreshKey = 0,
}: Props) {
  const [vouchers, setVouchers] = useState<LiveVoucher[]>([]);

  const load = useCallback(async () => {
    const list = await fetchLiveVouchers();
    setVouchers(list);
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  if (vouchers.length === 0) return null;

  const featured = vouchers[0];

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
              style={styles.chip}
              onPress={() => {
                onSelectCode?.(v.code);
                showAlert(
                  v.description ||
                    `${v.code} — ${formatVoucherOffer(v)}. Apply at checkout.`,
                  "Promo"
                );
              }}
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
    <View style={styles.banner}>
      <View style={styles.bannerIcon}>
        <TicketPercent size={18} color="#D9A51C" />
      </View>
      <View style={styles.bannerBody}>
        <Text style={styles.bannerEyebrow}>Live offer</Text>
        <Text style={styles.bannerTitle}>
          Use code{" "}
          <Text style={styles.bannerCode}>{featured.code}</Text>
        </Text>
        <Text style={styles.bannerSub} numberOfLines={2}>
          {featured.description?.trim() || formatVoucherOffer(featured)}
          {featured.min_subtotal > 0
            ? ` · Min order Rs. ${featured.min_subtotal}`
            : ""}
        </Text>
        {vouchers.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
            style={{ marginTop: 8 }}
          >
            {vouchers.slice(1).map((v) => (
              <Pressable
                key={v.id}
                style={styles.chip}
                onPress={() => {
                  onSelectCode?.(v.code);
                  showAlert(
                    v.description ||
                      `${v.code} — ${formatVoucherOffer(v)}`,
                    "Promo"
                  );
                }}
              >
                <Text style={styles.chipCode}>{v.code}</Text>
                <Text style={styles.chipOffer}>{formatVoucherOffer(v)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </View>
      <Pressable
        style={styles.copyBtn}
        onPress={() => {
          onSelectCode?.(featured.code);
          showAlert(
            `Code ${featured.code} ready — apply it in your cart.`,
            "Promo"
          );
        }}
        accessibilityLabel="Use promo code"
      >
        <Copy size={14} color="#3A2018" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 20,
    backgroundColor: "#3A2018",
    padding: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  bannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(217,165,28,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerBody: { flex: 1, minWidth: 0 },
  bannerEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    color: "rgba(255,252,247,0.55)",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  bannerTitle: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFCF7",
  },
  bannerCode: {
    color: "#D9A51C",
    fontWeight: "900",
  },
  bannerSub: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    color: "rgba(255,252,247,0.7)",
  },
  copyBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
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
