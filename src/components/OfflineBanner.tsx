import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useOfflineOrderQueue } from "@/stores/useOfflineOrderQueue";
import { useOrderStore } from "@/stores/useOrderStore";
import { useCartStore } from "@/stores/useCartStore";
import { useOrdersFocusStore } from "@/stores/useOrdersFocusStore";
import { errorMessage, showAlert } from "@/stores/useAlertStore";
import { PaymentInitiateError } from "@/lib/api";

/**
 * Top banner when offline, plus queued place-order retry when back online.
 */
export function OfflineBanner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [offline, setOffline] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const queue = useOfflineOrderQueue((s) => s.queue);
  const hydrate = useOfflineOrderQueue((s) => s.hydrate);
  const dequeue = useOfflineOrderQueue((s) => s.dequeue);
  const placeOrder = useOrderStore((s) => s.placeOrder);
  const clearCart = useCartStore((s) => s.clearCart);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const sub = NetInfo.addEventListener((state) => {
      const up =
        state.isConnected === true &&
        state.isInternetReachable !== false;
      setOffline(!up);
    });
    void NetInfo.fetch().then((state) => {
      const up =
        state.isConnected === true &&
        state.isInternetReachable !== false;
      setOffline(!up);
    });
    return () => sub();
  }, []);

  const flushQueue = useCallback(async () => {
    if (retrying || offline) return;
    const pending = useOfflineOrderQueue.getState().queue;
    if (pending.length === 0) return;
    setRetrying(true);
    try {
      for (const row of [...pending]) {
        try {
          const order = await placeOrder({
            items: row.items,
            address: row.address,
            paymentMethod: row.paymentMethod,
            orderType: row.orderType,
            specialInstructions: row.specialInstructions,
            tipAmount: row.tipAmount,
            voucherCode: row.voucherCode,
            transferReference: row.transferReference,
            proofImageUri: row.proofImageUri ?? null,
          });
          await dequeue(row.id);
          clearCart();
          useOrdersFocusStore.getState().setFocusOrderId(order.id);
          const redirect = useOrderStore.getState().lastPaymentRedirectUrl;
          if (redirect) {
            useOrderStore.getState().clearPaymentRedirect();
            void Linking.openURL(redirect).catch(() => undefined);
          }
          showAlert(
            `Order ${order.order_number} placed from your offline queue.`,
            "Order sent"
          );
          router.navigate("/orders");
        } catch (e) {
          if (e instanceof PaymentInitiateError) {
            await dequeue(row.id);
            clearCart();
            useOrdersFocusStore.getState().setFocusOrderId(e.orderId);
            showAlert(
              "Your order was created offline-retry, but payment still needs attention. Open Orders to finish payment.",
              "Payment needed"
            );
            router.navigate("/orders");
            continue;
          }
          showAlert(
            errorMessage(e, "Still can’t place the queued order. Try again shortly."),
            "Offline queue"
          );
          break;
        }
      }
    } finally {
      setRetrying(false);
    }
  }, [clearCart, dequeue, offline, placeOrder, retrying, router]);

  // Auto-flush once when connectivity returns.
  useEffect(() => {
    if (!offline && queue.length > 0) {
      void flushQueue();
    }
  }, [offline]); // eslint-disable-line react-hooks/exhaustive-deps -- flush on reconnect only

  if (!offline && queue.length === 0) return null;

  return (
    <View
      style={[styles.wrap, { paddingTop: Math.max(insets.top, 8) }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      {offline ? (
        <Text style={styles.text}>
          You’re offline
          {queue.length > 0
            ? ` · ${queue.length} order${queue.length === 1 ? "" : "s"} waiting`
            : " — some actions won’t work"}
        </Text>
      ) : (
        <Pressable
          onPress={() => {
            void flushQueue();
          }}
          disabled={retrying}
          style={styles.retryRow}
        >
          {retrying ? (
            <ActivityIndicator color="#FFF8EC" size="small" />
          ) : (
            <Text style={styles.text}>
              {queue.length} queued order{queue.length === 1 ? "" : "s"} — tap to
              send
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 200,
    backgroundColor: "#3A2018",
    paddingBottom: 8,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  text: {
    color: "#FFF8EC",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.2,
    textAlign: "center",
  },
  retryRow: {
    minHeight: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
