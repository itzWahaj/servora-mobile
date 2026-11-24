import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Vibration, View } from 'react-native';
import { useAndroidBackNavigation } from '@/hooks/useAndroidBackNavigation';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  interpolateColor,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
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
import { useCartStore } from '@/stores/useCartStore';
import { useOrderStore } from '@/stores/useOrderStore';
import { QuickCallFab } from '@/components/QuickCallFab';

/** Clearance for the collapsed watch on the right edge */
export const TAB_RAIL_WIDTH = 56;
export const TAB_RAIL_CLEARANCE = 68;

const TAB_HREFS = ['/menu', '/', '/cart', '/orders', '/profile'] as const;
const TAB_COUNT = TAB_HREFS.length;

/** Omnitrix dial — full covered face; tabs only on the upper arc */
const WATCH_SIZE = 56;
const DIAL_SIZE = 228;
const DIAL_R = DIAL_SIZE / 2;
const POD_SIZE = 40;
const POD_GAP = 14;
const ORBIT_R = DIAL_R - POD_SIZE / 2 - 14;
const ARC_STEP = 2 * Math.asin((POD_SIZE + POD_GAP) / (2 * ORBIT_R));
const ARC_SPAN = ARC_STEP * (TAB_COUNT - 1);
const ARC_START = -Math.PI / 2 - ARC_SPAN / 2;
const ARC_END = ARC_START + ARC_SPAN;

const SPRING_OPEN = { damping: 16, stiffness: 160, mass: 0.7 };
const SPRING_CLOSE = { damping: 18, stiffness: 220, mass: 0.55 };

type TabMeta = {
  href: (typeof TAB_HREFS)[number];
  name: string;
  label: string;
  icon: typeof Home;
};

const TABS: TabMeta[] = [
  { href: '/menu', name: 'menu', label: 'Menu', icon: UtensilsCrossed },
  { href: '/', name: 'index', label: 'Home', icon: Home },
  { href: '/cart', name: 'cart', label: 'Cart', icon: ShoppingBag },
  { href: '/orders', name: 'orders', label: 'Orders', icon: Clock },
  { href: '/profile', name: 'profile', label: 'Profile', icon: User },
];

type WatchContextValue = {
  open: SharedValue<number>;
  scrubAngle: SharedValue<number>;
  scrubbing: SharedValue<number>;
  isOpen: boolean;
  isScrubbing: boolean;
  activeIndex: number;
  openDial: () => void;
  closeDial: () => void;
  selectIndex: (navigate: () => void) => void;
};

const WatchContext = React.createContext<WatchContextValue | null>(null);

function pathToIndex(pathname: string): number {
  if (pathname === '/' || pathname === '') return 1;
  const i = TAB_HREFS.findIndex((h) => h !== '/' && pathname.startsWith(h));
  return i >= 0 ? i : 1;
}

function podAngle(index: number): number {
  'worklet';
  if (TAB_COUNT <= 1) return -Math.PI / 2;
  return ARC_START + index * ARC_STEP;
}

function nearestPodIndex(angle: number): number {
  'worklet';
  let best = 0;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (let i = 0; i < TAB_COUNT; i++) {
    const d = Math.abs(podAngle(i) - angle);
    if (d < bestDiff) {
      bestDiff = d;
      best = i;
    }
  }
  return best;
}

/** Soft proximity 0..1 from continuous scrub angle → pod */
function podProximity(index: number, angle: number, scrubbing: number): number {
  'worklet';
  if (scrubbing < 0.5) return 0;
  const d = Math.abs(podAngle(index) - angle);
  return interpolate(d, [0, ARC_STEP * 0.9], [1, 0], Extrapolation.CLAMP);
}

function clampAngleToArc(angle: number): number {
  'worklet';
  // Free within the upper arc; lower-half touch maps to the nearer end
  if (angle > 0) {
    return angle > Math.PI / 2 ? ARC_START : ARC_END;
  }
  return Math.min(ARC_END, Math.max(ARC_START, angle));
}

export default function FloatingTabs() {
  const itemCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );
  const hasActiveOrder = useOrderStore((s) => !!s.activeOrder);

  return (
    <Tabs style={styles.tabsRoot}>
      <TabSlot style={styles.slot} detachInactiveScreens={false} />

      <TabList asChild>
        <OmnitrixDial>
          {TABS.map((tab, index) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <DialPod
                index={index}
                icon={tab.icon}
                label={tab.label}
                badge={
                  tab.name === 'cart' && itemCount > 0 ? itemCount : undefined
                }
                dot={tab.name === 'orders' && hasActiveOrder}
              />
            </TabTrigger>
          ))}
        </OmnitrixDial>
      </TabList>

      <QuickCallFab />
    </Tabs>
  );
}

interface DialPodProps extends TabTriggerSlotProps {
  index: number;
  icon: typeof Home;
  label: string;
  badge?: number;
  dot?: boolean;
}

const DialPod = React.forwardRef(function DialPod(
  {
    index,
    icon: Icon,
    label,
    badge,
    dot,
    isFocused,
    onPress,
    ...props
  }: DialPodProps,
  ref: React.Ref<View>
) {
  const ctx = React.useContext(WatchContext);
  const angle = podAngle(index);

  const podStyle = useAnimatedStyle(() => {
    const t = ctx?.open.value ?? 0;
    const scrub = ctx?.scrubbing.value ?? 0;
    const scrubAng = ctx?.scrubAngle.value ?? -Math.PI / 2;
    const prox = podProximity(index, scrubAng, scrub);

    const x = Math.cos(angle) * ORBIT_R * t;
    const y = Math.sin(angle) * ORBIT_R * t;
    const appear = interpolate(t, [0, 0.55, 1], [0.2, 0.95, 1], Extrapolation.CLAMP);
    const opacity = interpolate(t, [0, 0.2, 1], [0, 0, 1], Extrapolation.CLAMP);

    return {
      opacity,
      transform: [
        { translateX: x },
        { translateY: y },
        { scale: appear * (1 + prox * 0.1) },
      ],
    };
  });

  const faceStyle = useAnimatedStyle(() => {
    const scrub = ctx?.scrubbing.value ?? 0;
    const scrubAng = ctx?.scrubAngle.value ?? -Math.PI / 2;
    const prox = podProximity(index, scrubAng, scrub);
    const idleActive = scrub < 0.5 && !!isFocused ? 1 : 0;
    const glow = Math.max(prox, idleActive);

    return {
      backgroundColor: interpolateColor(
        glow,
        [0, 0.55, 1],
        ['#3A2018', '#8A6A28', '#D9A51C']
      ),
      borderColor: interpolateColor(
        glow,
        [0, 1],
        ['rgba(217, 165, 28, 0.4)', 'rgba(255, 248, 236, 0.9)']
      ),
      transform: [{ scale: 1 + glow * 0.05 }],
    };
  });

  return (
    <Animated.View
      pointerEvents={ctx?.isOpen && !ctx.isScrubbing ? 'auto' : 'none'}
      style={[styles.podWrap, podStyle]}
    >
      <Pressable
        ref={ref}
        {...props}
        onPress={(e) => {
          if (!ctx?.isOpen) return;
          ctx.selectIndex(() => onPress?.(e));
        }}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!isFocused }}
        style={styles.podHit}
      >
        <Animated.View style={[styles.pod, faceStyle]}>
          <Icon size={17} color="#F8F0E4" strokeWidth={2.1} />
          {badge !== undefined && (
            <View style={styles.badge}>
              <Animated.Text style={styles.badgeText}>
                {badge > 99 ? '99+' : badge}
              </Animated.Text>
            </View>
          )}
          {dot && <View style={styles.dot} />}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
});

function OmnitrixDial({ children, ...rest }: TabListProps) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const anchorRef = useRef<View>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const open = useSharedValue(0);
  const spin = useSharedValue(0);
  const scrubbing = useSharedValue(0);
  const scrubAngle = useSharedValue(-Math.PI / 2);
  const scrubRadius = useSharedValue(ORBIT_R);
  const centerX = useSharedValue(0);
  const centerY = useSharedValue(0);
  const activeIndex = pathToIndex(pathname);
  const ActiveIcon = TABS[activeIndex]?.icon ?? Home;

  const itemCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );
  const hasActiveOrder = useOrderStore((s) => !!s.activeOrder);

  const measureCenter = useCallback(() => {
    anchorRef.current?.measureInWindow((x, y, w, h) => {
      centerX.value = x + w / 2;
      centerY.value = y + h - WATCH_SIZE / 2;
    });
  }, [centerX, centerY]);

  const openDial = useCallback(() => {
    measureCenter();
    setIsOpen(true);
    scrubAngle.value = podAngle(activeIndex);
    spin.value = withTiming(1, {
      duration: 360,
      easing: Easing.out(Easing.cubic),
    });
    open.value = withSpring(1, SPRING_OPEN);
  }, [activeIndex, measureCenter, open, scrubAngle, spin]);

  const closeDial = useCallback(() => {
    scrubbing.value = 0;
    setIsScrubbing(false);
    open.value = withSpring(0, SPRING_CLOSE);
    spin.value = withTiming(0, {
      duration: 260,
      easing: Easing.in(Easing.cubic),
    });
    setTimeout(() => setIsOpen(false), 280);
  }, [open, scrubbing, spin]);

  const selectIndex = useCallback(
    (navigate: () => void) => {
      navigate();
      setTimeout(() => closeDial(), 60);
    },
    [closeDial]
  );

  const toggleDial = useCallback(() => {
    if (isOpen) closeDial();
    else openDial();
  }, [closeDial, isOpen, openDial]);

  const beginScrub = useCallback(() => {
    measureCenter();
    scrubbing.value = 1;
    setIsScrubbing(true);
    scrubAngle.value = podAngle(activeIndex);
    scrubRadius.value = ORBIT_R;
    setIsOpen(true);
    spin.value = withTiming(1, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });
    open.value = withSpring(1, SPRING_OPEN);
  }, [
    activeIndex,
    measureCenter,
    open,
    scrubAngle,
    scrubRadius,
    scrubbing,
    spin,
  ]);

  useAndroidBackNavigation({
    isDialOpen: isOpen,
    onCloseDial: closeDial,
  });

  const endScrub = useCallback(
    (index: number) => {
      scrubbing.value = 0;
      setIsScrubbing(false);
      if (index >= 0 && index < TAB_COUNT) {
        const href = TAB_HREFS[index];
        if (href !== pathname) {
          // Tab switches replace so the hub history stays intentional.
          router.replace(href);
        }
        Vibration.vibrate(10);
        // Soft settle onto the chosen pod, then close
        scrubAngle.value = withTiming(podAngle(index), { duration: 120 });
        open.value = withTiming(1, { duration: 70 }, () => {
          open.value = withSpring(0, SPRING_CLOSE);
        });
        spin.value = withTiming(0, {
          duration: 240,
          easing: Easing.in(Easing.cubic),
        });
        setTimeout(() => setIsOpen(false), 300);
        return;
      }
      closeDial();
    },
    [closeDial, open, pathname, router, scrubAngle, scrubbing, spin]
  );

  const ctx = useMemo(
    () => ({
      open,
      scrubAngle,
      scrubbing,
      isOpen,
      isScrubbing,
      activeIndex,
      openDial,
      closeDial,
      selectIndex,
    }),
    [
      open,
      scrubAngle,
      scrubbing,
      isOpen,
      isScrubbing,
      activeIndex,
      openDial,
      closeDial,
      selectIndex,
    ]
  );

  const tapGesture = Gesture.Tap()
    .maxDuration(220)
    .onEnd(() => {
      runOnJS(toggleDial)();
    });

  const scrubGesture = Gesture.Pan()
    .activateAfterLongPress(130)
    .maxPointers(1)
    .onStart(() => {
      runOnJS(beginScrub)();
    })
    .onUpdate((e) => {
      const dx = e.absoluteX - centerX.value;
      const dy = e.absoluteY - centerY.value;
      const dist = Math.hypot(dx, dy);
      if (dist < 18) return;

      // Free continuous angle — follows the finger, no tab snapping
      const ang = clampAngleToArc(Math.atan2(dy, dx));
      scrubAngle.value = ang;
      // Cursor rides the ring freely (soft clamp toward orbit)
      const r = Math.min(ORBIT_R + 8, Math.max(WATCH_SIZE * 0.65, dist));
      scrubRadius.value = r;
    })
    .onEnd(() => {
      const idx = nearestPodIndex(scrubAngle.value);
      runOnJS(endScrub)(idx);
    })
    .onFinalize((_e, success) => {
      if (!success && scrubbing.value > 0.5) {
        runOnJS(closeDial)();
      }
    });

  const composedGesture = Gesture.Exclusive(scrubGesture, tapGesture);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0, 1], [0, 0.85]),
  }));

  const dialRingStyle = useAnimatedStyle(() => {
    const t = open.value;
    return {
      opacity: interpolate(t, [0, 0.15, 1], [0, 0.75, 1]),
      transform: [
        { scale: interpolate(t, [0, 1], [0.32, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  const coreStyle = useAnimatedStyle(() => {
    const t = open.value;
    const scrub = scrubbing.value;
    return {
      transform: [
        { scale: interpolate(t, [0, 1], [1, scrub > 0.5 ? 1.04 : 0.94]) },
        { rotate: `${interpolate(spin.value, [0, 1], [0, 70])}deg` },
      ],
      backgroundColor: t > 0.5 || scrub > 0.5 ? '#D9A51C' : '#2B1A15',
      borderColor:
        t > 0.4 || scrub > 0.5
          ? 'rgba(255, 248, 236, 0.88)'
          : 'rgba(217, 165, 28, 0.4)',
    };
  });

  const coreIconStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(spin.value, [0, 1], [0, -70])}deg` },
    ],
  }));

  /** Free cursor that tracks finger angle/radius continuously */
  const cursorStyle = useAnimatedStyle(() => {
    const t = open.value;
    const scrub = scrubbing.value;
    const ang = scrubAngle.value;
    const r = scrubRadius.value;
    return {
      opacity: scrub * interpolate(t, [0.25, 1], [0, 1], Extrapolation.CLAMP),
      transform: [
        { translateX: Math.cos(ang) * r },
        { translateY: Math.sin(ang) * r },
        { scale: 0.85 + scrub * 0.15 },
      ],
    };
  });

  return (
    <WatchContext.Provider value={ctx}>
      <View {...rest} pointerEvents="box-none" style={styles.host}>
        <Animated.View
          pointerEvents={isOpen && !isScrubbing ? 'auto' : 'none'}
          style={[styles.backdrop, backdropStyle]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={closeDial} />
        </Animated.View>

        <View
          pointerEvents="box-none"
          style={[
            styles.watchDock,
            { paddingBottom: Math.max(insets.bottom, 14) },
          ]}
        >
          <View
            ref={anchorRef}
            pointerEvents="box-none"
            style={styles.watchAnchor}
            onLayout={measureCenter}
          >
            <Animated.View
              pointerEvents="none"
              style={[styles.dialFace, dialRingStyle]}
            >
              <View style={styles.dialFaceInner} />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <View
                  key={deg}
                  style={[
                    styles.tick,
                    {
                      left: DIAL_R - 1,
                      top: DIAL_R - 4,
                      transform: [
                        { rotate: `${deg}deg` },
                        { translateY: -(DIAL_R - 14) },
                      ],
                    },
                  ]}
                />
              ))}
            </Animated.View>

            <View pointerEvents="box-none" style={styles.orbitLayer}>
              {React.Children.map(children, (child, i) => (
                <View key={i} pointerEvents="box-none" style={styles.podSlot}>
                  {child}
                </View>
              ))}
              <Animated.View
                pointerEvents="none"
                style={[styles.scrubCursor, cursorStyle]}
              />
            </View>

            <GestureDetector gesture={composedGesture}>
              <Animated.View style={[styles.core, coreStyle]}>
                <View
                  style={styles.coreHit}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isOpen ? 'Close tab dial' : 'Hold to scrub tabs, tap to open'
                  }
                >
                  <Animated.View style={coreIconStyle}>
                    <ActiveIcon
                      size={22}
                      color={isOpen ? '#2B1A15' : '#FFF8EC'}
                      strokeWidth={2.5}
                    />
                  </Animated.View>
                  {TABS[activeIndex]?.name === 'cart' &&
                  itemCount > 0 &&
                  !isOpen ? (
                    <View style={styles.coreBadge}>
                      <Animated.Text style={styles.badgeText}>
                        {itemCount > 99 ? '99+' : itemCount}
                      </Animated.Text>
                    </View>
                  ) : null}
                  {TABS[activeIndex]?.name === 'orders' &&
                  hasActiveOrder &&
                  !isOpen ? (
                    <View style={styles.coreDot} />
                  ) : null}
                </View>
              </Animated.View>
            </GestureDetector>
          </View>
        </View>
      </View>
    </WatchContext.Provider>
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
  host: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18, 8, 4, 0.45)',
  },
  watchDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  watchAnchor: {
    width: DIAL_SIZE,
    height: DIAL_R + WATCH_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  dialFace: {
    position: 'absolute',
    bottom: WATCH_SIZE / 2 - DIAL_R,
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_R,
    borderWidth: 3,
    borderColor: 'rgba(217, 165, 28, 0.7)',
    backgroundColor: 'rgba(43, 26, 21, 0.94)',
    overflow: 'hidden',
    shadowColor: '#D9A51C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 12,
  },
  dialFaceInner: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    bottom: 14,
    borderRadius: (DIAL_SIZE - 28) / 2,
    borderWidth: 1,
    borderColor: 'rgba(217, 165, 28, 0.22)',
  },
  tick: {
    position: 'absolute',
    width: 2,
    height: 7,
    borderRadius: 1,
    backgroundColor: 'rgba(217, 165, 28, 0.45)',
  },
  orbitLayer: {
    position: 'absolute',
    bottom: WATCH_SIZE / 2 - DIAL_R,
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    zIndex: 3,
  },
  podSlot: {
    ...StyleSheet.absoluteFillObject,
  },
  scrubCursor: {
    position: 'absolute',
    left: DIAL_R - 9,
    top: DIAL_R - 9,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(217, 165, 28, 0.35)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 248, 236, 0.7)',
    zIndex: 5,
  },
  podWrap: {
    position: 'absolute',
    width: POD_SIZE,
    height: POD_SIZE,
    left: DIAL_R - POD_SIZE / 2,
    top: DIAL_R - POD_SIZE / 2,
    zIndex: 4,
  },
  podHit: {
    width: POD_SIZE,
    height: POD_SIZE,
  },
  pod: {
    width: POD_SIZE,
    height: POD_SIZE,
    borderRadius: POD_SIZE / 2,
    backgroundColor: '#3A2018',
    borderWidth: 1.5,
    borderColor: 'rgba(217, 165, 28, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: {
    width: WATCH_SIZE,
    height: WATCH_SIZE,
    borderRadius: WATCH_SIZE / 2,
    backgroundColor: '#2B1A15',
    borderWidth: 2.5,
    borderColor: 'rgba(217, 165, 28, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
    shadowColor: '#1A0E0A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 14,
  },
  coreHit: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coreBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: '#D9362B',
    borderRadius: 7,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderColor: '#2B1A15',
  },
  coreDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#7BC45A',
    borderWidth: 1.5,
    borderColor: '#2B1A15',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#D9362B',
    borderRadius: 7,
    minWidth: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
    borderWidth: 1.5,
    borderColor: '#2B1A15',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '900',
  },
  dot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#7BC45A',
    borderWidth: 1.5,
    borderColor: '#2B1A15',
  },
});
