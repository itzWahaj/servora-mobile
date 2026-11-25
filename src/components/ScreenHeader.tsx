import React from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import {
  isHomePath,
  useNavHistoryStore,
} from "@/stores/useNavHistoryStore";

type ScreenHeaderProps = {
  title?: string;
  subtitle?: string;
  left?: React.ReactNode;
  right?: React.ReactNode;
  /** Custom title block — replaces title/subtitle when provided */
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Show the rewards-style chevron back control on the left. */
  showBack?: boolean;
  /** Override back press. Defaults to history / router.back / fallback. */
  onBack?: () => void;
  /** Where to go when there is no history (default home). */
  backFallbackHref?: Href;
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
  showBack = false,
  onBack,
  backFallbackHref = "/",
}: ScreenHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    const previous = useNavHistoryStore.getState().popToPrevious();
    if (previous != null && !isHomePath(previous)) {
      router.navigate(previous as Href);
      return;
    }
    if (previous != null) {
      router.navigate("/" as Href);
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(backFallbackHref);
  };

  const leftNode =
    left !== undefined
      ? left
      : showBack
        ? (
            <Pressable
              style={styles.backBtn}
              onPress={handleBack}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <ChevronLeft size={22} color="#3A2018" />
            </Pressable>
          )
        : null;

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.row}>
        {leftNode ? <View style={styles.left}>{leftNode}</View> : null}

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
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#F5EDE4",
    alignItems: "center",
    justifyContent: "center",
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
