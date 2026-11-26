import React, { useEffect, useState } from "react";
import {
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeInRight,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Phone, X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TENANT } from "@/constants/tenant";

/** Split "a / b", "a, b", "a | b", or "a or b" into dialable numbers. */
export function parsePhoneNumbers(raw: string): string[] {
  const parts = raw
    .split(/\s*(?:\/|,|\||\bor\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const digits = part.replace(/[^\d+]/g, "");
    if (digits.replace(/\D/g, "").length < 7) continue;
    if (seen.has(digits)) continue;
    seen.add(digits);
    out.push(part);
  }
  return out;
}

export function dialNumber(number: string) {
  Linking.openURL(`tel:${number.replace(/[^\d+]/g, "")}`);
}

type CallRestaurantModalProps = {
  visible: boolean;
  numbers: string[];
  restaurantName?: string;
  onClose: () => void;
};

const OPEN_MS = 380;
const CLOSE_MS = 240;

export function CallRestaurantModal({
  visible,
  numbers,
  restaurantName,
  onClose,
}: CallRestaurantModalProps) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [contentKey, setContentKey] = useState(0);
  const progress = useSharedValue(0);
  const iconPop = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      setContentKey((k) => k + 1);
      progress.value = 0;
      iconPop.value = 0;
      progress.value = withTiming(1, {
        duration: OPEN_MS,
        easing: Easing.out(Easing.cubic),
      });
      iconPop.value = withDelay(
        90,
        withSpring(1, { damping: 12, stiffness: 220 })
      );
      return;
    }
    progress.value = withTiming(0, {
      duration: CLOSE_MS,
      easing: Easing.in(Easing.cubic),
    });
    iconPop.value = withTiming(0, { duration: CLOSE_MS * 0.7 });
    const t = setTimeout(() => setMounted(false), CLOSE_MS + 20);
    return () => clearTimeout(t);
  }, [progress, iconPop, visible]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1]),
  }));

  const sheetStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: interpolate(p, [0, 0.35, 1], [0, 1, 1]),
      transform: [
        { translateY: interpolate(p, [0, 1], [72, 0]) },
        { scale: interpolate(p, [0, 1], [0.96, 1]) },
      ],
    };
  });

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(iconPop.value, [0, 1], [0.6, 1]) },
      { rotate: `${interpolate(iconPop.value, [0, 1], [-12, 0])}deg` },
    ],
    opacity: interpolate(iconPop.value, [0, 1], [0, 1]),
  }));

  if (!mounted) return null;

  const title = restaurantName?.trim() || TENANT.displayName;

  const requestClose = () => {
    // Animate out, then unmount via effect when visible flips.
    onClose();
  };

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      statusBarTranslucent
      onRequestClose={requestClose}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={requestClose}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            sheetStyle,
            { paddingBottom: Math.max(insets.bottom, 18) },
          ]}
        >
          <Animated.View
            key={`handle-${contentKey}`}
            entering={FadeInDown.delay(40).duration(240)}
            style={styles.handle}
          />

          <View style={styles.headerRow}>
            <Animated.View style={[styles.headerIcon, iconStyle]}>
              <Phone size={18} color="#2B1A15" strokeWidth={2.4} />
            </Animated.View>
            <Animated.View
              key={`hdr-${contentKey}`}
              entering={FadeInRight.delay(70).duration(280)}
              style={styles.headerText}
            >
              <Text style={styles.title}>Call restaurant</Text>
              <Text style={styles.subtitle} numberOfLines={1}>
                {title}
              </Text>
            </Animated.View>
            <Pressable
              onPress={requestClose}
              hitSlop={12}
              style={styles.closeBtn}
              accessibilityLabel="Close"
            >
              <X size={18} color="#C4B5A5" strokeWidth={2.2} />
            </Pressable>
          </View>

          <Animated.Text
            key={`hint-${contentKey}`}
            entering={FadeInDown.delay(100).duration(260)}
            style={styles.hint}
          >
            Choose a number to dial
          </Animated.Text>

          <View style={styles.list}>
            {numbers.map((number, i) => (
              <Animated.View
                key={`${contentKey}-${number}-${i}`}
                entering={FadeInDown.delay(130 + i * 55)
                  .duration(300)
                  .springify()
                  .damping(16)}
              >
                <Pressable
                  style={({ pressed }) => [
                    styles.row,
                    pressed && styles.rowPressed,
                  ]}
                  onPress={() => {
                    dialNumber(number);
                    requestClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Call ${number}`}
                >
                  <View style={styles.rowIcon}>
                    <Phone size={16} color="#D9A51C" strokeWidth={2.3} />
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowLabel}>
                      {i === 0 ? "Primary" : `Line ${i + 1}`}
                    </Text>
                    <Text style={styles.rowNumber}>{number}</Text>
                  </View>
                  <Text style={styles.rowAction}>Call</Text>
                </Pressable>
              </Animated.View>
            ))}
          </View>

          <Animated.View
            key={`cancel-${contentKey}`}
            entering={FadeInDown.delay(160 + numbers.length * 45).duration(260)}
          >
            <Pressable
              onPress={requestClose}
              style={({ pressed }) => [
                styles.cancel,
                pressed && styles.cancelPressed,
              ]}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

/**
 * Opens the dialer directly for one number, or shows the styled picker
 * when multiple numbers are present.
 */
export function useCallRestaurant(rawPhone: string, restaurantName?: string) {
  const [open, setOpen] = useState(false);
  const numbers = parsePhoneNumbers(rawPhone || "");

  const startCall = () => {
    if (numbers.length === 0) return;
    if (numbers.length === 1) {
      dialNumber(numbers[0]);
      return;
    }
    setOpen(true);
  };

  const modal = (
    <CallRestaurantModal
      visible={open}
      numbers={numbers}
      restaurantName={restaurantName}
      onClose={() => setOpen(false)}
    />
  );

  return { startCall, modal, numbers };
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(18, 8, 4, 0.55)",
  },
  sheet: {
    backgroundColor: "#1F110D",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(217, 165, 28, 0.28)",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(245, 237, 228, 0.22)",
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 6,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "#D9A51C",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    color: "#FFF8EC",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  subtitle: {
    color: "rgba(245, 237, 228, 0.55)",
    fontSize: 13,
    marginTop: 2,
    fontWeight: "500",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(245, 237, 228, 0.06)",
  },
  hint: {
    color: "rgba(245, 237, 228, 0.45)",
    fontSize: 12,
    marginBottom: 14,
    marginLeft: 52,
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: "rgba(245, 237, 228, 0.06)",
    borderWidth: 1,
    borderColor: "rgba(217, 165, 28, 0.18)",
  },
  rowPressed: {
    backgroundColor: "rgba(217, 165, 28, 0.16)",
    borderColor: "rgba(217, 165, 28, 0.45)",
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "rgba(217, 165, 28, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowLabel: {
    color: "rgba(245, 237, 228, 0.5)",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  rowNumber: {
    color: "#FFF8EC",
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  rowAction: {
    color: "#D9A51C",
    fontSize: 13,
    fontWeight: "800",
  },
  cancel: {
    marginTop: 14,
    alignItems: "center",
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: "rgba(245, 237, 228, 0.05)",
  },
  cancelPressed: {
    backgroundColor: "rgba(245, 237, 228, 0.1)",
  },
  cancelText: {
    color: "rgba(245, 237, 228, 0.65)",
    fontSize: 15,
    fontWeight: "700",
  },
});
