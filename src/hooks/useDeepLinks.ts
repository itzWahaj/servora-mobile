import { useEffect } from "react";
import * as Linking from "expo-linking";
import { useRouter, type Href } from "expo-router";
import { useOrdersFocusStore } from "@/stores/useOrdersFocusStore";

/**
 * Handle foodieslounge://… and https universal-style paths into tabs.
 * Examples:
 *   foodieslounge://orders
 *   foodieslounge://orders/123
 *   foodieslounge://menu
 *   foodieslounge://cart
 */
function routeFromUrl(url: string): Href | null {
  try {
    const parsed = Linking.parse(url);
    const path = (parsed.path || "").replace(/^\//, "");
    const host = (parsed.hostname || "").replace(/^\//, "");
    const raw = path || host;
    if (!raw) return "/";

    const ordersMatch = raw.match(/^orders\/(\d+)/i);
    if (ordersMatch) {
      const orderId = Number(ordersMatch[1]);
      if (Number.isFinite(orderId) && orderId > 0) {
        useOrdersFocusStore.getState().setFocusOrderId(orderId);
      }
      return "/orders";
    }

    if (raw === "orders") return "/orders";
    if (raw === "menu" || raw.startsWith("menu/")) return "/menu";
    if (raw === "cart") return "/cart";
    if (raw === "profile") return "/profile";
    if (raw === "rewards" || raw.startsWith("rewards/")) return "/rewards";
    if (raw === "home" || raw === "index") return "/";
    return null;
  } catch {
    return null;
  }
}

export function useDeepLinks() {
  const router = useRouter();

  useEffect(() => {
    const go = (url: string) => {
      const href = routeFromUrl(url);
      if (href) router.navigate(href);
    };

    void Linking.getInitialURL().then((url) => {
      if (url) go(url);
    });

    const sub = Linking.addEventListener("url", ({ url }) => go(url));
    return () => sub.remove();
  }, [router]);
}
