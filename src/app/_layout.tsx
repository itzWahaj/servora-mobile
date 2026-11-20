import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppAlert from '@/components/AppAlert';
import AppTabs from '@/components/app-tabs';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRestaurantStore } from '@/stores/useRestaurantStore';
import { useCartStore } from '@/stores/useCartStore';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { usePrefsStore } from '@/stores/usePrefsStore';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateCart = useCartStore((s) => s.hydrate);
  const hydrateFavorites = useFavoritesStore((s) => s.hydrate);
  const hydratePrefs = usePrefsStore((s) => s.hydrate);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);

  useEffect(() => {
    void hydrateAuth();
    void hydrateCart();
    void hydrateFavorites();
    void hydratePrefs();
    void fetchStatus({ force: true });
  }, [hydrateAuth, hydrateCart, hydrateFavorites, hydratePrefs, fetchStatus]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <View style={styles.root}>
          <AppTabs />
          <AnimatedSplashOverlay />
          <AppAlert />
        </View>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFCF7',
  },
});
