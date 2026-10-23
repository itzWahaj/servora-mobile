import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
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
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
    </ThemeProvider>
  );
}
