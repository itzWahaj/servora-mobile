import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import {
  Dimensions,
  Modal,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  FadeInUp,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { TENANT } from '@/constants/tenant';
import { getBakedTenantLogo, getTenantLogo } from '@/constants/tenantLogo';
import {
  cityFromAddress,
  formatOperatingHours,
} from '@/lib/restaurantDisplay';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRestaurantStore } from '@/stores/useRestaurantStore';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const bakedLogo = getBakedTenantLogo();

const HOLD_MS = 1400;
const EXIT_MS = 550;
const AUTH_WAIT_MAX_MS = 2500;

function FloatingOrb({
  size,
  color,
  top,
  left,
  delay,
  travel = 18,
}: {
  size: number;
  color: string;
  top: number;
  left: number;
  delay: number;
  travel?: number;
}) {
  const t = useSharedValue(0);

  useEffect(() => {
    t.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      )
    );
  }, [delay, t]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(t.value, [0, 1], [0, -travel]) },
      { translateX: interpolate(t.value, [0, 1], [0, travel * 0.35]) },
      { scale: interpolate(t.value, [0, 1], [1, 1.08]) },
    ],
    opacity: interpolate(t.value, [0, 0.5, 1], [0.35, 0.55, 0.35]),
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.orb,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          top,
          left,
        },
        style,
      ]}
    />
  );
}

function PulseRing() {
  const p = useSharedValue(0);

  useEffect(() => {
    p.value = withRepeat(
      withTiming(1, { duration: 2400, easing: Easing.out(Easing.cubic) }),
      -1,
      false
    );
  }, [p]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(p.value, [0, 1], [0.85, 1.55]) }],
    opacity: interpolate(p.value, [0, 0.2, 1], [0, 0.35, 0], Extrapolation.CLAMP),
  }));

  return <Animated.View pointerEvents="none" style={[styles.pulseRing, style]} />;
}

function ShimmerBar() {
  const x = useSharedValue(-1);

  useEffect(() => {
    x.value = withDelay(
      400,
      withRepeat(
        withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
        -1,
        false
      )
    );
  }, [x]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(x.value, [-1, 1], [-40, 40]) }],
    opacity: interpolate(x.value, [-1, 0, 1], [0.15, 0.55, 0.15]),
  }));

  return (
    <View style={styles.shimmerTrack}>
      <Animated.View style={[styles.shimmerThumb, style]} />
    </View>
  );
}

/**
 * True full-screen branded splash (Modal), not part of the home layout.
 * Covers tabs / home until exit animation finishes, then unmounts.
 */
export function AnimatedSplashOverlay() {
  const restaurant = useRestaurantStore((s) => s.restaurant);
  const authReady = useAuthStore((s) => s.authReady);
  const brandLogo = restaurant?.logo_url
    ? getTenantLogo(restaurant.logo_url)
    : bakedLogo;
  const displayName = restaurant?.name || TENANT.displayName;
  const city = cityFromAddress(restaurant?.address);
  const hours = formatOperatingHours(restaurant?.operating_hours);
  const [phase, setPhase] = useState<'boot' | 'show' | 'exit' | 'done'>('boot');
  const [holdDone, setHoldDone] = useState(false);
  const exit = useSharedValue(0);
  const logoScale = useSharedValue(0.72);
  const logoRotate = useSharedValue(-8);
  const glow = useSharedValue(0.4);

  // Drop the native splash ASAP — branded animated splash takes over.
  useEffect(() => {
    void SplashScreen.hideAsync().finally(() => setPhase('show'));
  }, []);

  // Restore system status bar after the full-screen splash Modal closes.
  useEffect(() => {
    if (phase !== 'done' && phase !== 'exit') return;
    RNStatusBar.setHidden(false);
    RNStatusBar.setBarStyle('dark-content');
    const sb = RNStatusBar as typeof RNStatusBar & {
      setBackgroundColor?: (color: string, animated?: boolean) => void;
      setTranslucent?: (translucent: boolean) => void;
    };
    sb.setBackgroundColor?.('#FFFCF7', true);
    sb.setTranslucent?.(false);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'show') return;

    logoScale.value = withSpring(1, { damping: 12, stiffness: 140 });
    logoRotate.value = withSpring(0, { damping: 14, stiffness: 120 });
    glow.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.45, { duration: 900, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );

    const timer = setTimeout(() => setHoldDone(true), HOLD_MS);
    return () => clearTimeout(timer);
  }, [phase, logoScale, logoRotate, glow]);

  // Don't reveal AuthGate/home until session hydrate finishes (or times out).
  useEffect(() => {
    if (phase !== 'show' || !holdDone) return;
    if (authReady) {
      setPhase('exit');
      return;
    }
    const timer = setTimeout(() => setPhase('exit'), AUTH_WAIT_MAX_MS);
    return () => clearTimeout(timer);
  }, [phase, holdDone, authReady]);

  useEffect(() => {
    if (phase !== 'exit') return;

    exit.value = withTiming(
      1,
      { duration: EXIT_MS, easing: Easing.inOut(Easing.cubic) },
      (finished) => {
        if (finished) scheduleOnRN(setPhase, 'done');
      }
    );
  }, [phase, exit]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(exit.value, [0, 1], [1, 0]),
    transform: [{ scale: interpolate(exit.value, [0, 1], [1, 1.08]) }],
  }));

  const logoStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: logoScale.value },
      { rotate: `${logoRotate.value}deg` },
    ],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: glow.value * 0.55,
    transform: [{ scale: interpolate(glow.value, [0.4, 1], [0.92, 1.12]) }],
  }));

  if (phase === 'done') return null;

  return (
    <Modal
      visible
      animationType="none"
      transparent={false}
      statusBarTranslucent={false}
      presentationStyle="fullScreen"
      onRequestClose={() => {}}
    >
      <Animated.View style={[styles.splashOverlay, overlayStyle]}>
        <View style={styles.atmosphere} pointerEvents="none">
          <FloatingOrb
            size={160}
            color="rgba(217,165,28,0.22)"
            top={SCREEN_H * 0.12}
            left={-40}
            delay={0}
            travel={22}
          />
          <FloatingOrb
            size={120}
            color="rgba(58,32,24,0.10)"
            top={SCREEN_H * 0.18}
            left={SCREEN_W * 0.62}
            delay={300}
            travel={16}
          />
          <FloatingOrb
            size={90}
            color="rgba(217,165,28,0.18)"
            top={SCREEN_H * 0.68}
            left={SCREEN_W * 0.1}
            delay={600}
            travel={20}
          />
          <FloatingOrb
            size={140}
            color="rgba(128,109,99,0.12)"
            top={SCREEN_H * 0.72}
            left={SCREEN_W * 0.55}
            delay={150}
            travel={14}
          />
        </View>

        <View style={styles.content}>
          <View style={styles.logoStage}>
            <Animated.View style={[styles.coreGlow, glowStyle]} />
            <PulseRing />
            <Animated.View style={[styles.logoCard, logoStyle]}>
              <Image
                source={brandLogo}
                style={styles.logo}
                contentFit="contain"
                transition={0}
              />
            </Animated.View>
          </View>

          {phase !== 'boot' && (
            <>
              <Animated.Text
                entering={FadeInUp.delay(180).duration(520).springify().damping(16)}
                style={styles.brandName}
              >
                {displayName}
              </Animated.Text>

              {city ? (
                <Animated.View
                  entering={FadeIn.delay(320).duration(500)}
                  style={styles.accentRow}
                >
                  <View style={styles.accentLine} />
                  <Text style={styles.tagline}>{city}</Text>
                  <View style={styles.accentLine} />
                </Animated.View>
              ) : null}

              {hours ? (
                <Animated.Text
                  entering={FadeInDown.delay(420).duration(480)}
                  style={styles.hours}
                >
                  {hours}
                </Animated.Text>
              ) : null}

              <Animated.View
                entering={FadeIn.delay(560).duration(500)}
                style={styles.shimmerWrap}
              >
                <ShimmerBar />
              </Animated.View>
            </>
          )}
        </View>
      </Animated.View>
    </Modal>
  );
}

export function AnimatedIcon() {
  const scale = useSharedValue(0.8);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 12, stiffness: 160 });
  }, [scale]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <View style={styles.iconContainer}>
      <Animated.View style={[styles.logoCardCompact, style]}>
        <Image source={bakedLogo} style={styles.logoCompact} contentFit="contain" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: {
    width: SCREEN_W,
    height: SCREEN_H,
    backgroundColor: '#FFFCF7',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  atmosphere: {
    ...StyleSheet.absoluteFill,
  },
  orb: {
    position: 'absolute',
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    zIndex: 2,
  },
  logoStage: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  coreGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#D9A51C',
  },
  pulseRing: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 2,
    borderColor: 'rgba(217,165,28,0.55)',
  },
  logoCard: {
    width: 128,
    height: 128,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9DED5',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#3A2018',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 12,
    overflow: 'hidden',
  },
  logo: {
    width: 104,
    height: 104,
  },
  brandName: {
    fontSize: 26,
    fontWeight: '800',
    color: '#3A2018',
    letterSpacing: -0.6,
    textAlign: 'center',
    marginTop: 10,
  },
  accentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  accentLine: {
    width: 28,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#D9A51C',
  },
  tagline: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D9A51C',
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  hours: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
    color: '#806D63',
  },
  shimmerWrap: {
    marginTop: 28,
  },
  shimmerTrack: {
    width: 72,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(58,32,24,0.08)',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shimmerThumb: {
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D9A51C',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 128,
    height: 128,
    zIndex: 100,
  },
  logoCardCompact: {
    width: 128,
    height: 128,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9DED5',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoCompact: {
    width: 104,
    height: 104,
  },
});
