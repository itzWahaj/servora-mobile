import React, { useCallback, useEffect, useMemo } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname, useRouter } from 'expo-router';
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import {
  Home,
  UtensilsCrossed,
  ShoppingBag,
  Clock,
  User,
} from 'lucide-react-native';
import { scheduleOnRN } from 'react-native-worklets';
import { useCartStore } from '@/stores/useCartStore';
import { useOrderStore } from '@/stores/useOrderStore';

const SPRING = { damping: 20, stiffness: 240, mass: 0.75 };

const TAB_HREFS = ['/', '/menu', '/cart', '/orders', '/profile'] as const;

type TabLayout = { x: number; width: number };

type TabBarContextValue = {
  setTabLayout: (index: number, layout: TabLayout) => void;
  moveIndicator: (index: number, layout?: TabLayout) => void;
};

const TabBarContext = React.createContext<TabBarContextValue | null>(null);

function pathToIndex(pathname: string): number {
  if (pathname === '/' || pathname === '') return 0;
  const i = TAB_HREFS.findIndex((h) => h !== '/' && pathname.startsWith(h));
  return i >= 0 ? i : 0;
}

export default function FloatingTabs() {
  const itemCount = useCartStore((s) => s.getItemCount());
  const activeOrder = useOrderStore((s) => s.activeOrder);
  const pathname = usePathname();
  const router = useRouter();
  const activeIndexShared = useSharedValue(pathToIndex(pathname));

  useEffect(() => {
    activeIndexShared.value = pathToIndex(pathname);
  }, [pathname, activeIndexShared]);

  const goToIndex = useCallback(
    (next: number) => {
      if (next < 0 || next >= TAB_HREFS.length) return;
      const current = pathToIndex(pathname);
      if (next === current) return;
      router.navigate(TAB_HREFS[next]);
    },
    [pathname, router]
  );

  const swipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-32, 32])
        .failOffsetY([-20, 20])
        .onEnd((e) => {
          'worklet';
          const idx = activeIndexShared.value;
          const goNext =
            e.translationX < -60 || (e.translationX < -28 && e.velocityX < -500);
          const goPrev =
            e.translationX > 60 || (e.translationX > 28 && e.velocityX > 500);
          if (goNext) {
            scheduleOnRN(goToIndex, idx + 1);
          } else if (goPrev) {
            scheduleOnRN(goToIndex, idx - 1);
          }
        }),
    [activeIndexShared, goToIndex]
  );

  return (
    <GestureHandlerRootView style={styles.tabsRoot}>
      <Tabs style={styles.tabsRoot}>
        <GestureDetector gesture={swipe}>
          <View style={styles.slotWrap}>
            {/* Default TabSlot — reliable screen mounting / layout */}
            <TabSlot style={styles.slot} />
          </View>
        </GestureDetector>

        <TabList asChild>
          <CustomTabList>
            <TabTrigger name="index" href="/" asChild>
              <TabButton icon={Home} label="Home" index={0} />
            </TabTrigger>

            <TabTrigger name="menu" href="/menu" asChild>
              <TabButton icon={UtensilsCrossed} label="Menu" index={1} />
            </TabTrigger>

            <TabTrigger name="cart" href="/cart" asChild>
              <TabButton
                icon={ShoppingBag}
                label="Cart"
                index={2}
                badge={itemCount > 0 ? itemCount : undefined}
              />
            </TabTrigger>

            <TabTrigger name="orders" href="/orders" asChild>
              <TabButton
                icon={Clock}
                label="Orders"
                index={3}
                dot={!!activeOrder}
              />
            </TabTrigger>

            <TabTrigger name="profile" href="/profile" asChild>
              <TabButton icon={User} label="Profile" index={4} />
            </TabTrigger>
          </CustomTabList>
        </TabList>
      </Tabs>
    </GestureHandlerRootView>
  );
}

interface TabButtonProps extends TabTriggerSlotProps {
  icon: typeof Home;
  label: string;
  index: number;
  badge?: number;
  dot?: boolean;
}

const TabButton = React.forwardRef<View, TabButtonProps>(function TabButton(
  { icon: Icon, label, index, badge, dot, isFocused, ...props },
  ref
) {
  const ctx = React.useContext(TabBarContext);
  const progress = useSharedValue(isFocused ? 1 : 0);
  const press = useSharedValue(0);
  const hover = useSharedValue(0);

  useEffect(() => {
    progress.value = withSpring(isFocused ? 1 : 0, SPRING);
    if (isFocused) ctx?.moveIndicator(index);
  }, [isFocused, index, ctx, progress]);

  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const layout = {
        x: e.nativeEvent.layout.x,
        width: e.nativeEvent.layout.width,
      };
      ctx?.setTabLayout(index, layout);
      if (isFocused) ctx?.moveIndicator(index, layout);
    },
    [ctx, index, isFocused]
  );

  const highlightStyle = useAnimatedStyle(() => {
    const strength = Math.max(press.value, hover.value * 0.72);
    return {
      opacity: strength * (isFocused ? 0.55 : 1),
      transform: [{ scale: 0.88 + strength * 0.12 }],
      backgroundColor: interpolateColor(
        strength,
        [0, 1],
        ['rgba(217, 165, 28, 0)', 'rgba(217, 165, 28, 0.22)']
      ),
    };
  });

  const contentStyle = useAnimatedStyle(() => {
    const strength = Math.max(press.value, hover.value * 0.55);
    return {
      transform: [
        { scale: 1 - strength * 0.07 },
        { translateY: interpolate(progress.value, [0, 1], [1.5, 0]) },
      ],
    };
  });

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: 0.9 + progress.value * 0.16 + press.value * 0.04 },
    ],
  }));

  const labelStyle = useAnimatedStyle(() => {
    const strength = Math.max(press.value, hover.value * 0.6);
    return {
      color: interpolateColor(
        Math.max(progress.value, strength * 0.85),
        [0, 1],
        ['#8A766C', '#3A2018']
      ),
      opacity: 0.65 + progress.value * 0.35 + strength * 0.2,
      transform: [{ scale: 0.96 + progress.value * 0.04 + strength * 0.02 }],
    };
  });

  return (
    <Pressable
      ref={ref}
      {...props}
      onLayout={onLayout}
      onHoverIn={() => {
        hover.value = withTiming(1, { duration: 140 });
      }}
      onHoverOut={() => {
        hover.value = withTiming(0, { duration: 180 });
      }}
      onPressIn={() => {
        press.value = withTiming(1, { duration: 80 });
      }}
      onPressOut={() => {
        press.value = withTiming(0, { duration: 180 });
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      style={styles.tabButton}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.tabHighlight, highlightStyle]}
      />
      <Animated.View style={[styles.tabContent, contentStyle]}>
        <Animated.View style={[styles.iconContainer, iconStyle]}>
          <Icon
            size={21}
            color={isFocused ? '#3A2018' : '#8A766C'}
            strokeWidth={isFocused ? 2.7 : 2}
          />
          {badge !== undefined && (
            <View style={styles.badge}>
              <Animated.Text style={styles.badgeText}>
                {badge > 99 ? '99+' : badge}
              </Animated.Text>
            </View>
          )}
          {dot && <View style={styles.dot} />}
        </Animated.View>
        <Animated.Text style={[styles.tabLabel, labelStyle]}>
          {label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
});

function CustomTabList(props: TabListProps) {
  const insets = useSafeAreaInsets();
  const indicatorX = useSharedValue(0);
  const indicatorW = useSharedValue(0);
  const ready = useSharedValue(0);
  const layoutsRef = React.useRef<Record<number, TabLayout>>({});

  const setTabLayout = useCallback((index: number, layout: TabLayout) => {
    layoutsRef.current[index] = layout;
  }, []);

  const moveIndicator = useCallback(
    (index: number, layout?: TabLayout) => {
      const next = layout ?? layoutsRef.current[index];
      if (!next) return;
      if (ready.value === 1) {
        indicatorX.value = withSpring(next.x, SPRING);
        indicatorW.value = withSpring(next.width, SPRING);
      } else {
        indicatorX.value = next.x;
        indicatorW.value = next.width;
        ready.value = 1;
      }
    },
    [indicatorX, indicatorW, ready]
  );

  const contextValue = useMemo(
    () => ({ setTabLayout, moveIndicator }),
    [setTabLayout, moveIndicator]
  );

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    width: Math.max(indicatorW.value, 1),
    opacity: ready.value,
  }));

  return (
    <TabBarContext.Provider value={contextValue}>
      <View
        {...props}
        pointerEvents="box-none"
        style={[
          styles.tabListContainer,
          { paddingBottom: Math.max(insets.bottom, 10) },
        ]}
      >
        <Animated.View entering={FadeIn.duration(400)} style={styles.innerContainer}>
          <View style={styles.innerSheen} pointerEvents="none" />
          <Animated.View style={[styles.activePill, indicatorStyle]} />
          <View style={styles.tabsRow}>{props.children}</View>
        </Animated.View>
      </View>
    </TabBarContext.Provider>
  );
}

const styles = StyleSheet.create({
  tabsRoot: {
    flex: 1,
    backgroundColor: '#FFFCF7',
  },
  slotWrap: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    alignItems: 'center',
    zIndex: 50,
  },
  innerContainer: {
    position: 'relative',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 252, 247, 0.96)',
    borderColor: 'rgba(233, 222, 213, 0.95)',
    borderWidth: 1,
    borderRadius: 30,
    paddingVertical: 7,
    paddingHorizontal: 7,
    shadowColor: '#3A2018',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
    elevation: 14,
    overflow: 'hidden',
  },
  innerSheen: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(245, 237, 228, 0.35)',
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activePill: {
    position: 'absolute',
    top: 7,
    bottom: 7,
    left: 0,
    borderRadius: 22,
    backgroundColor: '#F5EDE4',
    borderWidth: 1,
    borderColor: 'rgba(217, 165, 28, 0.25)',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 22,
    zIndex: 1,
    overflow: 'hidden',
  },
  tabHighlight: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(217, 165, 28, 0.28)',
  },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    height: 24,
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: 0.25,
    fontWeight: '700',
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -12,
    backgroundColor: '#D9362B',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#FFFCF7',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#4D8A35',
    borderWidth: 1.5,
    borderColor: '#FFFCF7',
  },
});
