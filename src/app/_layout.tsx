import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthGate } from '@/components/AuthGate';
import AppAlert from '@/components/AppAlert';
import AppTabs from '@/components/app-tabs';
import { StaffShell } from '@/components/StaffShell';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRestaurantStore } from '@/stores/useRestaurantStore';
import { useCartStore } from '@/stores/useCartStore';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { usePrefsStore } from '@/stores/usePrefsStore';
import { isStaffUser } from '@/lib/api';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateCart = useCartStore((s) => s.hydrate);
  const hydrateFavorites = useFavoritesStore((s) => s.hydrate);
  const hydratePrefs = usePrefsStore((s) => s.hydrate);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);
  const authReady = useAuthStore((s) => s.authReady);
  const customer = useAuthStore((s) => s.customer);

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
          {authReady ? (
            customer ? (
              isStaffUser(customer) ? <StaffShell /> : <AppTabs />
            ) : (
              <AuthGate />
            )
          ) : (
            <View style={styles.root} />
          )}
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
