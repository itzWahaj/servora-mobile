import React, { useEffect, useRef } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useIsFocused } from "@react-navigation/native";
import { usePathname } from "expo-router";

type Props = {
  children: React.ReactNode;
};

const TAB_ORDER = ["/menu", "/cart", "/", "/orders", "/profile"] as const;
const ENTER_MS = 260;
const ENTER_EASE = Easing.bezier(0.22, 1, 0.36, 1);

function tabIndex(path: string): number {
  if (!path || path === "/") return 2;
  const i = TAB_ORDER.findIndex((h) => h !== "/" && path.startsWith(h));
  return i >= 0 ? i : 2;
}

/**
 * Enter-only tab animation. Unfocused screens stay fully opaque so the
 * navigator can swap without a blank flash (fade-out-on-blur caused the
 * sticky 1–2s empty frame while focus/route caught up).
 */
export function ScreenTransition({ children }: Props) {
  const focused = useIsFocused();
  const pathname = usePathname();
  const wasFocused = useRef(focused);
  const prevPath = useRef(pathname || "/");
  const skipFirst = useRef(true);

  const progress = useSharedValue(1);
  const dir = useSharedValue(0);

  useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false;
      wasFocused.current = focused;
      prevPath.current = pathname || "/";
      return;
    }

    if (!focused) {
      wasFocused.current = false;
      return;
    }

    const entering = !wasFocused.current;
    wasFocused.current = true;
    if (!entering) {
      prevPath.current = pathname || "/";
      return;
    }

    const from = tabIndex(prevPath.current);
    const to = tabIndex(pathname || "/");
    dir.value = to === from ? 0 : to > from ? 1 : -1;
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: ENTER_MS,
      easing: ENTER_EASE,
    });
    prevPath.current = pathname || "/";
  }, [focused, pathname, progress, dir]);

  const style = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      flex: 1,
      // Never fully invisible during enter — keeps perceived nav snappy
      opacity: 0.55 + p * 0.45,
      transform: [
        { translateX: (1 - p) * dir.value * 40 },
        { translateY: (1 - p) * 8 },
        { scale: 0.975 + p * 0.025 },
      ],
    };
  });

  return (
    <Animated.View style={[styles.root, style]} pointerEvents="box-none">
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
