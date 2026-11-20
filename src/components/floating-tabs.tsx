import React, { useCallback, useEffect, useMemo } from 'react';
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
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
import { useCartStore } from '@/stores/useCartStore';
import { useOrderStore } from '@/stores/useOrderStore';

const PILL_MS = 160;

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
  const itemCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );
  const hasActiveOrder = useOrderStore((s) => !!s.activeOrder);

  return (
    <Tabs style={styles.tabsRoot}>
      {/* Keep visited screens attached — detach/reattach felt like a reload. */}
      <TabSlot style={styles.slot} detachInactiveScreens={false} />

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
              dot={hasActiveOrder}
            />
          </TabTrigger>

          <TabTrigger name="profile" href="/profile" asChild>
            <TabButton icon={User} label="Profile" index={4} />
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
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
  { icon: Icon, label, index, badge, dot, isFocused, onPress, ...props },
  ref
) {
  const ctx = React.useContext(TabBarContext);
  const progress = useSharedValue(isFocused ? 1 : 0);
  const press = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(isFocused ? 1 : 0, { duration: PILL_MS });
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

  const highlightStyle = useAnimatedStyle(() => ({
    opacity: press.value * (isFocused ? 0.1 : 0.22),
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.92 + progress.value * 0.1 }],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      progress.value,
      [0, 1],
      ['#8A766C', '#3A2018']
    ),
    opacity: 0.72 + progress.value * 0.28,
  }));

  return (
    <Pressable
      ref={ref}
      {...props}
      onLayout={onLayout}
      onPress={(e) => {
        // Move the pill immediately — don't wait for route focus.
        ctx?.moveIndicator(index);
        onPress?.(e);
      }}
      onPressIn={() => {
        press.value = withTiming(1, { duration: 60 });
      }}
      onPressOut={() => {
        press.value = withTiming(0, { duration: 120 });
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      style={styles.tabButton}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.tabHighlight, highlightStyle]}
      />
      <View style={styles.tabContent}>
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
      </View>
    </Pressable>
  );
});

function CustomTabList(props: TabListProps) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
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
        indicatorX.value = withTiming(next.x, { duration: PILL_MS });
        indicatorW.value = withTiming(next.width, { duration: PILL_MS });
      } else {
        indicatorX.value = next.x;
        indicatorW.value = next.width;
        ready.value = 1;
      }
    },
    [indicatorX, indicatorW, ready]
  );

  // Keep pill in sync if route changes without a tab press (e.g. router.push).
  useEffect(() => {
    moveIndicator(pathToIndex(pathname));
  }, [pathname, moveIndicator]);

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
        <Animated.View entering={FadeIn.duration(280)} style={styles.innerContainer}>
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
    backgroundColor: 'rgba(58, 32, 24, 0.08)',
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
