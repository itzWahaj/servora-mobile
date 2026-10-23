import React from "react";
import { View, StyleSheet, type ViewStyle } from "react-native";

type Props = {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: ViewStyle;
};

export function Skeleton({
  width = "100%",
  height = 14,
  radius = 10,
  style,
}: Props) {
  return (
    <View
      style={[
        styles.base,
        { width: width as number | `${number}%`, height, borderRadius: radius },
        style,
      ]}
    />
  );
}

export function MenuSkeletonList() {
  return (
    <View style={styles.list}>
      {[0, 1, 2, 3].map((i) => (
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

const styles = StyleSheet.create({
  base: {
    backgroundColor: "#E9DED5",
    opacity: 0.7,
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
});
