import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
  type ViewProps,
} from 'react-native';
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

/** Home sits at top-center of the upper arc (middle index). */
const TAB_HREFS = ['/menu', '/cart', '/', '/orders', '/profile'] as const;
const TAB_COUNT = TAB_HREFS.length;
const HOME_INDEX = 2;

/** Omnitrix dial — full covered face; tabs only on the upper arc */
const WATCH_SIZE = 60;
const DIAL_SIZE = 292;
const DIAL_R = DIAL_SIZE / 2;
const POD_SIZE = 46;
const HOME_POD_SIZE = 58;
const LABEL_CLEARANCE = 48;
const LABEL_PILL_WIDTH = 100;
const LABEL_PILL_HEIGHT = 32;
/** Gap from pod edge to pill center, along the outward radial. */
const LABEL_RADIAL_GAP = 30;
const ANCHOR_PAD_X = LABEL_PILL_WIDTH / 2 + 20;
const ANCHOR_WIDTH = DIAL_SIZE + ANCHOR_PAD_X * 2;
/** Equal angular spacing — same center-to-center distance on the orbit. */
const ORBIT_R = DIAL_R - HOME_POD_SIZE / 2 - 20;
const ARC_SPAN = (Math.PI * 170) / 180;
const ARC_STEP = ARC_SPAN / (TAB_COUNT - 1);
const ARC_START = -Math.PI / 2 - ARC_SPAN / 2;
const ARC_END = ARC_START + ARC_SPAN;

const SPRING_OPEN = { damping: 16, stiffness: 160, mass: 0.7 };

type TabMeta = {
  href: (typeof TAB_HREFS)[number];
  name: string;
  label: string;
  icon: typeof Home;
};

const TABS: TabMeta[] = [
  { href: '/menu', name: 'menu', label: 'Menu', icon: UtensilsCrossed },
  { href: '/cart', name: 'cart', label: 'Cart', icon: ShoppingBag },
  { href: '/', name: 'index', label: 'Home', icon: Home },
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
  if (pathname === '/' || pathname === '') return HOME_INDEX;
  const i = TAB_HREFS.findIndex((h) => h !== '/' && pathname.startsWith(h));
  return i >= 0 ? i : HOME_INDEX;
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
  const [dialActive, setDialActive] = useState(false);
  const itemCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );
  const hasActiveOrder = useOrderStore((s) => !!s.activeOrder);

  return (
    <Tabs style={styles.tabsRoot}>
      <TabSlot style={styles.slot} detachInactiveScreens={false} />

      {/*
        Route registry (hidden). Must include every screen under Tabs —
        e.g. /rewards — or web falls back to the first tab (/menu).
      */}
      <TabList style={styles.hiddenTabList}>
        {TABS.map((tab) => (
          <TabTrigger key={tab.name} name={tab.name} href={tab.href} />
        ))}
        <TabTrigger name="rewards" href="/rewards" />
      </TabList>

      {/* Visible dial — TabTriggers reference names only (no href). */}
      <OmnitrixDial onActiveChange={setDialActive}>
        {TABS.map((tab, index) => (
          <TabTrigger key={tab.name} name={tab.name} asChild>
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

      <QuickCallFab blocked={dialActive} />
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
  const isHome = index === HOME_INDEX;
  const size = isHome ? HOME_POD_SIZE : POD_SIZE;

  const podStyle = useAnimatedStyle(() => {
    const t = ctx?.open.value ?? 0;
    const scrub = ctx?.scrubbing.value ?? 0;
    const scrubAng = ctx?.scrubAngle.value ?? -Math.PI / 2;
    const prox = podProximity(index, scrubAng, scrub);

    const x = Math.cos(angle) * ORBIT_R * t;
    const y = Math.sin(angle) * ORBIT_R * t;
    const appear = interpolate(t, [0, 0.55, 1], [0.2, 0.95, 1], Extrapolation.CLAMP);
    const opacity = interpolate(t, [0, 0.2, 1], [0, 0, 1], Extrapolation.CLAMP);
    const homeBoost = isHome ? 1.06 : 1;
    const scrubBoost = 1 + prox * (isHome ? 0.16 : 0.12);

    return {
      opacity,
      transform: [
        { translateX: x },
        { translateY: y },
        { scale: appear * homeBoost * scrubBoost },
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
        [0, 0.5, 1],
        [isHome ? '#4A2A1C' : '#2E1A14', '#7A5520', '#E0B03A']
      ),
      borderColor: interpolateColor(
        glow,
        [0, 1],
        [
          isHome ? 'rgba(232, 196, 96, 0.7)' : 'rgba(217, 165, 28, 0.35)',
          'rgba(255, 248, 236, 0.95)',
        ]
      ),
      shadowOpacity: 0.25 + glow * 0.45,
      transform: [{ scale: 1 + glow * (isHome ? 0.07 : 0.05) }],
    };
  });

  const haloStyle = useAnimatedStyle(() => {
    const scrub = ctx?.scrubbing.value ?? 0;
    const scrubAng = ctx?.scrubAngle.value ?? -Math.PI / 2;
    const prox = podProximity(index, scrubAng, scrub);
    const idleActive = scrub < 0.5 && !!isFocused ? 1 : 0;
    const glow = Math.max(prox, idleActive);
    return {
      opacity: 0.15 + glow * 0.75,
      transform: [{ scale: 0.92 + glow * 0.18 }],
    };
  });

  // Pill sits radially outward from this pod’s center (by its arc angle)
  const labelOutX =
    size / 2 + Math.cos(angle) * (size / 2 + LABEL_RADIAL_GAP);
  const labelOutY =
    size / 2 + Math.sin(angle) * (size / 2 + LABEL_RADIAL_GAP);

  const labelStyle = useAnimatedStyle(() => {
    const scrub = ctx?.scrubbing.value ?? 0;
    const scrubAng = ctx?.scrubAngle.value ?? -Math.PI / 2;
    const prox = podProximity(index, scrubAng, scrub);
    // Only the nearest tab shows its name — avoids pile-ups
    const show = scrub > 0.5 && prox > 0.55 ? prox : 0;
    const pop = interpolate(show, [0, 1], [0.85, 1], Extrapolation.CLAMP);
    return {
      opacity: show,
      transform: [
        { translateX: labelOutX - LABEL_PILL_WIDTH / 2 },
        {
          translateY:
            labelOutY -
            LABEL_PILL_HEIGHT / 2 +
            interpolate(show, [0, 1], [6, 0], Extrapolation.CLAMP),
        },
        { scale: pop },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents={ctx?.isOpen && !ctx.isScrubbing ? 'auto' : 'none'}
      style={[
        styles.podWrap,
        {
          width: size,
          height: size,
          left: DIAL_R - size / 2,
          top: DIAL_R - size / 2,
        },
        isHome && styles.podWrapHome,
        podStyle,
      ]}
    >
      <Animated.View pointerEvents="none" style={[styles.podLabelWrap, labelStyle]}>
        <Text
          numberOfLines={1}
          style={[styles.podLabelText, isHome && styles.podLabelTextHome]}
        >
          {label}
        </Text>
      </Animated.View>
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
        style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.podHalo,
            {
              width: size + 14,
              height: size + 14,
              borderRadius: (size + 14) / 2,
            },
            haloStyle,
          ]}
        />
        <Animated.View
          style={[
            styles.pod,
            isHome && styles.podHome,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: isHome ? 2.5 : 1.75,
            },
            faceStyle,
          ]}
        >
          <View
            pointerEvents="none"
            style={[
              styles.podInset,
              {
                width: size - (isHome ? 10 : 8),
                height: size - (isHome ? 10 : 8),
                borderRadius: (size - (isHome ? 10 : 8)) / 2,
              },
            ]}
          />
          <Icon
            size={isHome ? 24 : 18}
            color="#FFF8EC"
            strokeWidth={isHome ? 2.5 : 2.2}
          />
        </Animated.View>
      </Pressable>
      {/* Outside Pressable + circular face so Android doesn’t clip badges. */}
      {badge !== undefined ? (
        <View style={styles.badge} pointerEvents="none">
          <Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text>
        </View>
      ) : null}
      {dot ? <View style={styles.dot} pointerEvents="none" /> : null}
    </Animated.View>
  );
});

function OmnitrixDial({
  children,
  onActiveChange,
  ...rest
}: ViewProps & { onActiveChange?: (active: boolean) => void }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const anchorRef = useRef<View>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const dialActive = isOpen || isScrubbing;

  React.useEffect(() => {
    onActiveChange?.(dialActive);
  }, [dialActive, onActiveChange]);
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
    open.value = withTiming(0, {
      duration: 180,
      easing: Easing.in(Easing.cubic),
    });
    spin.value = withTiming(0, {
      duration: 180,
      easing: Easing.in(Easing.cubic),
    });
    setTimeout(() => setIsOpen(false), 190);
  }, [open, scrubbing, spin]);

  const selectIndex = useCallback(
    (navigate: () => void) => {
      // Navigate first so the destination paints under a closing dial
      navigate();
      closeDial();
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
        Vibration.vibrate(10);
        if (href !== pathname) {
          // navigate keeps tab screens warm; replace caused remount lag
          router.navigate(href);
        }
        // Snap dial shut immediately — don't wait on settle/spring
        scrubAngle.value = podAngle(index);
        open.value = withTiming(0, {
          duration: 160,
          easing: Easing.in(Easing.cubic),
        });
        spin.value = withTiming(0, {
          duration: 160,
          easing: Easing.in(Easing.cubic),
        });
        setTimeout(() => setIsOpen(false), 170);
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
    const lit = t > 0.45 || scrub > 0.5 ? 1 : 0;
    return {
      transform: [
        { scale: interpolate(t, [0, 1], [1, scrub > 0.5 ? 1.06 : 0.92]) },
        { rotate: `${interpolate(spin.value, [0, 1], [0, 70])}deg` },
      ],
      backgroundColor: interpolateColor(
        lit,
        [0, 1],
        ['#2B1A15', '#E8C45A']
      ),
      borderColor: interpolateColor(
        lit,
        [0, 1],
        ['rgba(217, 165, 28, 0.45)', 'rgba(255, 248, 236, 0.95)']
      ),
      shadowOpacity: 0.35 + lit * 0.25,
    };
  });

  const coreHaloStyle = useAnimatedStyle(() => {
    const t = open.value;
    const scrub = scrubbing.value;
    return {
      opacity: interpolate(t, [0, 1], [0.2, scrub > 0.5 ? 0.9 : 0.55]),
      transform: [
        { scale: interpolate(t, [0, 1], [0.92, scrub > 0.5 ? 1.18 : 1.08]) },
      ],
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
        {/* Full-screen shield — blocks page scroll/taps while dial is up */}
        <Animated.View
          pointerEvents={dialActive ? 'auto' : 'none'}
          style={[styles.backdrop, backdropStyle]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={isScrubbing ? undefined : closeDial}
            disabled={isScrubbing}
            accessibilityLabel="Dismiss tab dial"
          />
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
              <View style={styles.dialBezelOuter} />
              <View style={styles.dialBezelMid} />
              <View style={styles.dialFaceInner} />
              <View style={styles.orbitTrack} />
              {TABS.map((_, i) => {
                const deg = (podAngle(i) * 180) / Math.PI + 90;
                return (
                  <View
                    key={`tick-${i}`}
                    style={[
                      styles.tick,
                      {
                        left: DIAL_R - 1.5,
                        top: DIAL_R - 5,
                        transform: [
                          { rotate: `${deg}deg` },
                          { translateY: -(ORBIT_R + 6) },
                        ],
                      },
                    ]}
                  />
                );
              })}
              <View style={styles.dialCoreWell} />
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
                <Animated.View
                  pointerEvents="none"
                  style={[styles.coreHalo, coreHaloStyle]}
                />
                <View
                  style={styles.coreHit}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isOpen ? 'Close tab dial' : 'Hold to scrub tabs, tap to open'
                  }
                >
                  <Animated.View style={coreIconStyle}>
                    <ActiveIcon
                      size={24}
                      color={isOpen ? '#2B1A15' : '#FFF8EC'}
                      strokeWidth={2.6}
                    />
                  </Animated.View>
                  {/* Always surface cart / active-order cues on the collapsed dial. */}
                  {itemCount > 0 && !isOpen ? (
                    <View style={styles.coreBadge} pointerEvents="none">
                      <Text style={styles.badgeText}>
                        {itemCount > 99 ? '99+' : itemCount}
                      </Text>
                    </View>
                  ) : null}
                  {hasActiveOrder && !isOpen ? (
                    <View
                      style={[
                        styles.coreDot,
                        itemCount > 0 && styles.coreDotWithBadge,
                      ]}
                      pointerEvents="none"
                    />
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
  hiddenTabList: {
    display: 'none',
  },
  host: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(12, 6, 4, 0.58)',
    zIndex: 1,
  },
  watchDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 2,
  },
  watchAnchor: {
    width: ANCHOR_WIDTH,
    // Room for radially outward pills (top + sides)
    height: DIAL_R + WATCH_SIZE / 2 + LABEL_CLEARANCE + LABEL_PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  dialFace: {
    position: 'absolute',
    left: ANCHOR_PAD_X,
    bottom: WATCH_SIZE / 2 - DIAL_R,
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_R,
    borderWidth: 0,
    backgroundColor: 'rgba(28, 16, 12, 0.96)',
    overflow: 'hidden',
    shadowColor: '#D9A51C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 16,
  },
  dialBezelOuter: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: DIAL_R,
    borderWidth: 4,
    borderColor: 'rgba(232, 196, 96, 0.85)',
  },
  dialBezelMid: {
    position: 'absolute',
    top: 7,
    left: 7,
    right: 7,
    bottom: 7,
    borderRadius: (DIAL_SIZE - 14) / 2,
    borderWidth: 1.5,
    borderColor: 'rgba(120, 72, 36, 0.9)',
    backgroundColor: 'rgba(48, 28, 20, 0.55)',
  },
  dialFaceInner: {
    position: 'absolute',
    top: 18,
    left: 18,
    right: 18,
    bottom: 18,
    borderRadius: (DIAL_SIZE - 36) / 2,
    borderWidth: 1,
    borderColor: 'rgba(217, 165, 28, 0.18)',
    backgroundColor: 'rgba(18, 10, 8, 0.55)',
  },
  orbitTrack: {
    position: 'absolute',
    left: DIAL_R - ORBIT_R,
    top: DIAL_R - ORBIT_R,
    width: ORBIT_R * 2,
    height: ORBIT_R * 2,
    borderRadius: ORBIT_R,
    borderWidth: 1.5,
    borderColor: 'rgba(217, 165, 28, 0.22)',
    borderStyle: 'dashed',
  },
  dialCoreWell: {
    position: 'absolute',
    left: DIAL_R - WATCH_SIZE * 0.72,
    top: DIAL_R - WATCH_SIZE * 0.72,
    width: WATCH_SIZE * 1.44,
    height: WATCH_SIZE * 1.44,
    borderRadius: WATCH_SIZE * 0.72,
    borderWidth: 1,
    borderColor: 'rgba(217, 165, 28, 0.2)',
    backgroundColor: 'rgba(10, 6, 4, 0.35)',
  },
  tick: {
    position: 'absolute',
    width: 3,
    height: 10,
    borderRadius: 2,
    backgroundColor: 'rgba(232, 196, 96, 0.55)',
  },
  orbitLayer: {
    position: 'absolute',
    left: ANCHOR_PAD_X,
    bottom: WATCH_SIZE / 2 - DIAL_R,
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    zIndex: 3,
    overflow: 'visible',
  },
  scrubCursor: {
    position: 'absolute',
    left: DIAL_R - 11,
    top: DIAL_R - 11,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(232, 196, 96, 0.45)',
    borderWidth: 2,
    borderColor: 'rgba(255, 248, 236, 0.9)',
    shadowColor: '#E8C45A',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    zIndex: 5,
  },
  podWrap: {
    position: 'absolute',
    width: POD_SIZE,
    height: POD_SIZE,
    left: DIAL_R - POD_SIZE / 2,
    top: DIAL_R - POD_SIZE / 2,
    zIndex: 4,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  podWrapHome: {
    zIndex: 6,
  },
  podSlot: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'visible',
  },
  podHalo: {
    position: 'absolute',
    backgroundColor: 'rgba(232, 196, 96, 0.28)',
  },
  podLabelWrap: {
    position: 'absolute',
    // Anchored at pod center; animated transform fans each pill outward
    left: 0,
    top: 0,
    width: LABEL_PILL_WIDTH,
    height: LABEL_PILL_HEIGHT,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(22, 12, 8, 0.94)',
    borderWidth: 1.5,
    borderColor: 'rgba(232, 196, 96, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 12,
  },
  podLabelText: {
    color: '#FFF8EC',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.4,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  podLabelTextHome: {
    fontSize: 14,
    letterSpacing: 0.5,
  },
  pod: {
    width: POD_SIZE,
    height: POD_SIZE,
    borderRadius: POD_SIZE / 2,
    backgroundColor: '#2E1A14',
    borderWidth: 1.75,
    borderColor: 'rgba(217, 165, 28, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    shadowColor: '#E8C45A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  podHome: {
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 10,
  },
  podInset: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(255, 248, 236, 0.08)',
  },
  core: {
    width: WATCH_SIZE,
    height: WATCH_SIZE,
    borderRadius: WATCH_SIZE / 2,
    backgroundColor: '#2B1A15',
    borderWidth: 3,
    borderColor: 'rgba(217, 165, 28, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 6,
    overflow: 'visible',
    shadowColor: '#E8C45A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 16,
  },
  coreHalo: {
    position: 'absolute',
    width: WATCH_SIZE + 18,
    height: WATCH_SIZE + 18,
    borderRadius: (WATCH_SIZE + 18) / 2,
    borderWidth: 2,
    borderColor: 'rgba(232, 196, 96, 0.55)',
    backgroundColor: 'rgba(232, 196, 96, 0.12)',
  },
  coreHit: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  coreBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#D9362B',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: '#FFF8EC',
    zIndex: 20,
    elevation: 20,
  },
  coreDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4D8A35',
    borderWidth: 2,
    borderColor: '#FFF8EC',
    zIndex: 20,
    elevation: 20,
  },
  coreDotWithBadge: {
    // Keep the live-order cue visible beside the cart count.
    top: 2,
    right: undefined,
    left: -2,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#D9362B',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: '#FFF8EC',
    zIndex: 20,
    elevation: 20,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    lineHeight: 12,
  },
  dot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#4D8A35',
    borderWidth: 2,
    borderColor: '#FFF8EC',
    zIndex: 20,
    elevation: 20,
  },
});
