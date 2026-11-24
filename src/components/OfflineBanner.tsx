import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Thin top banner when the device has no network.
 * Does not block interaction — just makes offline state obvious.
 */
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sub = NetInfo.addEventListener((state) => {
      const up =
        state.isConnected === true &&
        state.isInternetReachable !== false;
      setOffline(!up);
    });
    void NetInfo.fetch().then((state) => {
      const up =
        state.isConnected === true &&
        state.isInternetReachable !== false;
      setOffline(!up);
    });
    return () => sub();
  }, []);

  if (!offline) return null;

  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, { paddingTop: Math.max(insets.top, 8) }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text}>You’re offline — some actions won’t work</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 200,
    backgroundColor: "#3A2018",
    paddingBottom: 8,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  text: {
    color: "#FFF8EC",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
});
