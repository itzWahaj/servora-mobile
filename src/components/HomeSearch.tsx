import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  Image,
  StyleSheet,
  ScrollView,
  Keyboard,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search, X, Plus, Clock } from 'lucide-react-native';
import { MenuItem, Category } from '@/types';
import { resolveMenuImageUrl } from '@/lib/menuImages';

type Props = {
  visible: boolean;
  query: string;
  onQueryChange: (q: string) => void;
  onClose: () => void;
  results: MenuItem[];
  categories: Category[];
  onAdd: (item: MenuItem) => void;
};

const OPEN_MS = 340;
const CLOSE_MS = 260;

export function HomeSearch({
  visible,
  query,
  onQueryChange,
  onClose,
  results,
  categories,
  onAdd,
}: Props) {
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const progress = useSharedValue(0);
  const [mounted, setMounted] = React.useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      progress.value = withTiming(1, {
        duration: OPEN_MS,
        easing: Easing.out(Easing.cubic),
      });
      const t = setTimeout(() => inputRef.current?.focus(), 180);
      return () => clearTimeout(t);
    }

    progress.value = withTiming(
      0,
      { duration: CLOSE_MS, easing: Easing.in(Easing.cubic) },
      (finished) => {
        if (finished) {
          scheduleOnRN(setMounted, false);
        }
      }
    );
  }, [visible, progress]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 1]),
  }));

  const panelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.35, 1], [0, 1, 1]),
    transform: [
      {
        translateY: interpolate(progress.value, [0, 1], [-18, 0]),
      },
      {
        scale: interpolate(progress.value, [0, 1], [0.96, 1]),
      },
    ],
  }));

  const handleClose = () => {
    Keyboard.dismiss();
    onClose();
  };

  if (!mounted) return null;

  const trimmed = query.trim();
  const showHint = trimmed.length > 0 && trimmed.length < 2;
  const showResults = trimmed.length >= 2;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
      </Animated.View>

      <Animated.View
        style={[
          styles.panel,
          { paddingTop: insets.top + 8 },
          panelStyle,
        ]}
      >
        <View style={styles.searchRow}>
          <View style={styles.inputShell}>
            <Search size={18} color="#806D63" />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={onQueryChange}
              placeholder="Search pizzas, fries, rolls…"
              placeholderTextColor="#806D63"
              style={styles.input}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="never"
            />
            {query.length > 0 && (
              <Pressable
                hitSlop={8}
                onPress={() => onQueryChange('')}
                style={styles.clearBtn}
              >
                <X size={14} color="#806D63" />
              </Pressable>
            )}
          </View>
          <Pressable onPress={handleClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.resultsScroll}
          contentContainerStyle={styles.resultsContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {trimmed.length === 0 && (
            <Animated.Text
              entering={FadeIn.duration(220)}
              style={styles.hint}
            >
              Type at least 2 characters to search the menu
            </Animated.Text>
          )}

          {showHint && (
            <Animated.Text
              entering={FadeIn.duration(180)}
              style={styles.hint}
            >
              Keep typing… ({2 - trimmed.length} more)
            </Animated.Text>
          )}

          {showResults && results.length === 0 && (
            <Animated.View entering={FadeInDown.duration(240)} style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No matches</Text>
              <Text style={styles.emptySub}>
                Nothing found for “{trimmed}”. Try another dish name.
              </Text>
            </Animated.View>
          )}

          {showResults &&
            results.map((item, idx) => (
              <Animated.View
                key={item.id}
                entering={FadeInDown.delay(Math.min(idx * 40, 240)).duration(280)}
                exiting={FadeOut.duration(120)}
              >
                <Pressable
                  style={styles.resultCard}
                  onPress={() => onAdd(item)}
                >
                  <Image
                    source={{
                      uri: resolveMenuImageUrl(item, categories),
                    }}
                    style={styles.resultImage}
                  />
                  <View style={styles.resultBody}>
                    <Text style={styles.resultName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.resultDesc} numberOfLines={2}>
                      {item.description}
                    </Text>
                    <View style={styles.resultMeta}>
                      <View style={styles.prepRow}>
                        <Clock size={12} color="#D9A51C" />
                        <Text style={styles.prepText}>
                          {item.prep_time_minutes} mins
                        </Text>
                      </View>
                      <Text style={styles.price}>Rs. {item.price}</Text>
                    </View>
                  </View>
                  <Pressable
                    style={styles.addBtn}
                    onPress={() => onAdd(item)}
                  >
                    <Plus size={16} color="#FFFFFF" strokeWidth={3} />
                  </Pressable>
                </Pressable>
              </Animated.View>
            ))}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

/** Compact header search trigger button */
export function HomeSearchButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.75 }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Search menu"
    >
      <Search size={20} color="#3A2018" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(43, 26, 21, 0.28)',
    zIndex: 80,
  },
  panel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    maxHeight: '78%',
    backgroundColor: '#FFFCF7',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    borderBottomWidth: 1,
    borderColor: '#E9DED5',
    shadowColor: '#3A2018',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 16,
    zIndex: 90,
    overflow: 'hidden',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 10,
  },
  inputShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#E9DED5',
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 10,
  },
  input: {
    flex: 1,
    color: '#2B1A15',
    fontSize: 15,
    fontWeight: '500',
    padding: 0,
  },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F5EDE4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#3A2018',
  },
  resultsScroll: {
    maxHeight: 420,
  },
  resultsContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 10,
  },
  hint: {
    textAlign: 'center',
    color: '#806D63',
    fontSize: 13,
    fontWeight: '500',
    paddingVertical: 28,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#3A2018',
  },
  emptySub: {
    fontSize: 13,
    color: '#806D63',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 24,
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E9DED5',
    padding: 10,
    gap: 12,
  },
  resultImage: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: '#F5EDE4',
  },
  resultBody: {
    flex: 1,
    gap: 2,
  },
  resultName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#3A2018',
  },
  resultDesc: {
    fontSize: 11,
    color: '#806D63',
    lineHeight: 15,
  },
  resultMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  prepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  prepText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#806D63',
  },
  price: {
    fontSize: 13,
    fontWeight: '800',
    color: '#3A2018',
  },
  addBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#3A2018',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#F5EDE4',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
