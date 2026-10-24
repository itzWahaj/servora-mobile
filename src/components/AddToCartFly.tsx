import React, { useEffect } from "react";
import { Image, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

export type CartFly = {
  id: string;
  imageUri: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
};

type OverlayProps = {
  flights: CartFly[];
  onFlightEnd: (id: string) => void;
};

const SIZE = 44;
const DURATION = 620;

function FlightBubble({
  flight,
  onEnd,
}: {
  flight: CartFly;
  onEnd: (id: string) => void;
}) {
  const progress = useSharedValue(0);
  const scale = useSharedValue(0.55);

  useEffect(() => {
    scale.value = withSequence(
      withTiming(1.05, { duration: 120, easing: Easing.out(Easing.cubic) }),
      withTiming(0.35, {
        duration: DURATION - 120,
        easing: Easing.in(Easing.cubic),
      })
    );
    progress.value = withTiming(
      1,
      { duration: DURATION, easing: Easing.inOut(Easing.cubic) },
      (finished) => {
        if (finished) scheduleOnRN(onEnd, flight.id);
      }
    );
  }, [flight.id, onEnd, progress, scale]);

  const style = useAnimatedStyle(() => {
    const t = progress.value;
    // Slight arc upward mid-flight
    const arc = -48 * Math.sin(Math.PI * t);
    const x = flight.fromX + (flight.toX - flight.fromX) * t - SIZE / 2;
    const y = flight.fromY + (flight.toY - flight.fromY) * t + arc - SIZE / 2;
    return {
      transform: [{ translateX: x }, { translateY: y }, { scale: scale.value }],
      opacity: 1 - t * 0.15,
    };
  });

  return (
    <Animated.View style={[styles.bubble, style]} pointerEvents="none">
      <Image source={{ uri: flight.imageUri }} style={styles.image} />
    </Animated.View>
  );
}

export function AddToCartFlyOverlay({ flights, onFlightEnd }: OverlayProps) {
  if (flights.length === 0) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {flights.map((flight) => (
        <FlightBubble key={flight.id} flight={flight} onEnd={onFlightEnd} />
      ))}
    </View>
  );
}

type Point = { x: number; y: number };

/** Measure a view's center in window coordinates. */
export function measureCenter(
  ref: React.RefObject<View | null>
): Promise<Point | null> {
  return new Promise((resolve) => {
    const node = ref.current;
    if (!node || typeof (node as View).measureInWindow !== "function") {
      resolve(null);
      return;
    }
    (node as View).measureInWindow((x, y, w, h) => {
      if (w === 0 && h === 0) {
        resolve(null);
        return;
      }
      resolve({ x: x + w / 2, y: y + h / 2 });
    });
  });
}

const styles = StyleSheet.create({
  bubble: {
    position: "absolute",
    top: 0,
    left: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    backgroundColor: "#F5EDE4",
    shadowColor: "#3A2018",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 12,
    zIndex: 200,
  },
  image: {
    width: "100%",
    height: "100%",
  },
});
