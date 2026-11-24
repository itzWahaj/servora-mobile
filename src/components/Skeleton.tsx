import React, { useEffect } from "react";
import { View, StyleSheet, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type Props = {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: ViewStyle;
};

/** Soft pulsing cream block — used as the atom for page skeletons. */
export function Skeleton({
  width = "100%",
  height = 14,
  radius = 10,
  style,
}: Props) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      -1,
      true
    );
  }, [pulse]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.42, 0.88]),
  }));

  return (
    <Animated.View
      style={[
        styles.base,
        { width: width as number | `${number}%`, height, borderRadius: radius },
        animStyle,
        style,
      ]}
    />
  );
}

export function MenuSkeletonList() {
  return (
    <View style={styles.list}>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={72} height={72} radius={16} />
          <View style={styles.col}>
            <Skeleton width="70%" height={14} />
            <Skeleton width="90%" height={10} style={{ marginTop: 8 }} />
            <Skeleton width="40%" height={12} style={{ marginTop: 10 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function HomeSkeleton() {
  return (
    <View style={styles.homeWrap}>
      <Skeleton width="100%" height={148} radius={22} />
      <View style={styles.sectionGap}>
        <Skeleton width="40%" height={16} radius={8} />
        <View style={styles.hRow}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.catCard}>
              <Skeleton width={88} height={72} radius={14} />
              <Skeleton
                width="80%"
                height={10}
                radius={6}
                style={{ marginTop: 8, alignSelf: "center" }}
              />
            </View>
          ))}
        </View>
      </View>
      <View style={styles.sectionGap}>
        <Skeleton width="48%" height={16} radius={8} />
        <View style={styles.hRow}>
          {[0, 1].map((i) => (
            <View key={i} style={styles.featureCard}>
              <Skeleton width="100%" height={110} radius={16} />
              <Skeleton width="70%" height={12} style={{ marginTop: 10 }} />
              <Skeleton width="40%" height={12} style={{ marginTop: 8 }} />
            </View>
          ))}
        </View>
      </View>
      <MenuSkeletonList />
    </View>
  );
}

export function OrdersSkeleton() {
  return (
    <View style={styles.ordersWrap}>
      <View style={styles.ordersHero}>
        <Skeleton width={48} height={48} radius={24} />
        <Skeleton width="55%" height={16} style={{ marginTop: 14 }} />
        <Skeleton width="80%" height={11} style={{ marginTop: 8 }} />
        <Skeleton width={120} height={36} radius={12} style={{ marginTop: 16 }} />
      </View>
      <Skeleton width="45%" height={14} style={{ marginTop: 8 }} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={styles.orderCard}>
          <View style={styles.orderCardTop}>
            <Skeleton width="40%" height={12} />
            <Skeleton width={64} height={20} radius={10} />
          </View>
          <Skeleton width="75%" height={11} style={{ marginTop: 12 }} />
          <Skeleton width="50%" height={11} style={{ marginTop: 8 }} />
        </View>
      ))}
    </View>
  );
}

export function ProfileSkeleton() {
  return (
    <View style={styles.profileWrap}>
      <View style={styles.profileCard}>
        <Skeleton width={56} height={56} radius={28} />
        <View style={{ flex: 1, gap: 8 }}>
          <Skeleton width="60%" height={14} />
          <Skeleton width="80%" height={11} />
          <Skeleton width="70%" height={11} />
        </View>
      </View>
      <View style={styles.loyaltySkel}>
        <Skeleton width="35%" height={14} />
        <Skeleton width="25%" height={14} />
        <Skeleton width="100%" height={8} radius={4} style={{ marginTop: 14 }} />
      </View>
      <View style={styles.sectionSkel}>
        <Skeleton width="50%" height={14} />
        <Skeleton width="100%" height={54} radius={14} style={{ marginTop: 12 }} />
        <Skeleton width="100%" height={54} radius={14} style={{ marginTop: 10 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: "#E9DED5",
  },
  list: {
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  row: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 10,
  },
  col: {
    flex: 1,
    justifyContent: "center",
  },
  homeWrap: {
    gap: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },
  sectionGap: { gap: 12 },
  hRow: { flexDirection: "row", gap: 12 },
  catCard: {
    width: 96,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 8,
  },
  featureCard: {
    width: 180,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 10,
  },
  ordersWrap: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  ordersHero: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#E9DED5",
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 14,
  },
  orderCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  profileWrap: {
    gap: 14,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  profileCard: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 16,
  },
  loyaltySkel: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionSkel: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E9DED5",
    padding: 16,
  },
});
