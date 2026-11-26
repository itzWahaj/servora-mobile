import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { StatusBar as RNStatusBar, StyleSheet, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthGate } from '@/components/AuthGate';
import { FulfillmentGate } from '@/components/FulfillmentGate';
import AppAlert from '@/components/AppAlert';
import AppTabs from '@/components/app-tabs';
import { StaffShell } from '@/components/StaffShell';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useAuthStore } from '@/stores/useAuthStore';
import { useRestaurantStore } from '@/stores/useRestaurantStore';
import { useCartStore } from '@/stores/useCartStore';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { usePrefsStore } from '@/stores/usePrefsStore';
import { useMenuStore } from '@/stores/useMenuStore';
import { useOfflineOrderQueue } from '@/stores/useOfflineOrderQueue';
import { useDeepLinks } from '@/hooks/useDeepLinks';
import { isStaffUser } from '@/lib/api';

SplashScreen.preventAutoHideAsync();

const BRAND_BG = '#FFFCF7';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateCart = useCartStore((s) => s.hydrate);
  const hydrateFavorites = useFavoritesStore((s) => s.hydrate);
  const hydratePrefs = usePrefsStore((s) => s.hydrate);
  const hydrateOfflineQueue = useOfflineOrderQueue((s) => s.hydrate);
  const hydrateMenu = useMenuStore((s) => s.hydrate);
  const fetchMenu = useMenuStore((s) => s.fetchMenu);
  const fetchStatus = useRestaurantStore((s) => s.fetchStatus);
  const authReady = useAuthStore((s) => s.authReady);
  const customer = useAuthStore((s) => s.customer);
  const selectedAddress = useAuthStore((s) => s.selectedAddress);
  const prefsHydrated = usePrefsStore((s) => s.hydrated);
  const orderType = usePrefsStore((s) => s.orderType);
  const fulfillmentSetupDone = usePrefsStore((s) => s.fulfillmentSetupDone);

  useDeepLinks();

  useEffect(() => {
    void hydrateAuth();
    void hydrateCart();
    void hydrateFavorites();
    void hydratePrefs();
    void hydrateOfflineQueue();
    void hydrateMenu();
    void fetchStatus({ force: true });
  }, [
    hydrateAuth,
    hydrateCart,
    hydrateFavorites,
    hydratePrefs,
    hydrateOfflineQueue,
    hydrateMenu,
    fetchStatus,
  ]);

  // Prefetch public menu catalog early (disk hydrate first, then network).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await hydrateMenu();
      if (cancelled) return;
      void fetchMenu();
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrateMenu, fetchMenu]);

  // Keep clock / wifi / battery visible (splash Modal can hide them on Android).
  useEffect(() => {
    RNStatusBar.setHidden(false);
    RNStatusBar.setBarStyle('dark-content');
    const sb = RNStatusBar as typeof RNStatusBar & {
      setBackgroundColor?: (color: string, animated?: boolean) => void;
      setTranslucent?: (translucent: boolean) => void;
    };
    sb.setBackgroundColor?.(BRAND_BG, true);
    sb.setTranslucent?.(false);
    void SystemUI.setBackgroundColorAsync(BRAND_BG);
  }, []);

  // Delivery / pickup only after a signed-in customer — never before AuthGate.
  const needsFulfillmentGate =
    Boolean(customer) &&
    prefsHydrated &&
    (!fulfillmentSetupDone ||
      (orderType === 'delivery' && !selectedAddress));

  return (
    <GestureHandlerRootView style={styles.root}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <View style={styles.root}>
          <StatusBar style="dark" hidden={false} />
          {authReady ? (
            !customer ? (
              <AuthGate />
            ) : isStaffUser(customer) ? (
              <StaffShell />
            ) : needsFulfillmentGate ? (
              <FulfillmentGate />
            ) : (
              <AppTabs />
            )
          ) : (
            <View style={styles.root} />
          )}
          <OfflineBanner />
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
