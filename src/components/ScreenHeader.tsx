import React from "react";
import {
  View,
  Text,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
type ScreenHeaderProps = {
  title?: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  /** Custom title block — replaces title/subtitle when provided */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Compact page header — clean row, clears the right tab rail.
 */
export function ScreenHeader({
  title,
  subtitle,
  left,
  right,
  children,
  style,
}: ScreenHeaderProps) {
  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.row}>
        {left ? <View style={styles.left}>{left}</View> : null}

        <View style={styles.copy}>
          {children ? (
            children
          ) : (
            <>
              {title ? (
                <Text style={styles.title} numberOfLines={1}>
                  {title}
                </Text>
              ) : null}
              {subtitle ? (
                <Text style={styles.subtitle} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </>
          )}
        </View>

        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingLeft: 16,
    // Keep actions clear of the vertical rail without starving the title
    paddingRight: 16,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: "#FFFCF7",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E9DED5",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
  },
  left: {
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#2B1A15",
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "#806D63",
    marginTop: 1,
  },
});
