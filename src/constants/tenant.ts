/**
 * Baked per-tenant identity for white-label APK builds.
 * Never let the user pick another restaurant — these values are compile-time / env.
 *
 * Set via EXPO_PUBLIC_* (see .env.example) or app.config.js → expo.extra.
 */
import Constants from "expo-constants";
import { BRAND } from "./brand";

type TenantExtra = {
  restaurantId?: number | string;
  restaurantSlug?: string;
  restaurantName?: string;
  apiBaseUrl?: string;
  androidPackage?: string;
};

const extra = (Constants.expoConfig?.extra ?? {}) as TenantExtra;

function positiveInt(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : fallback;
}

const DEFAULT_API = (
  process.env.EXPO_PUBLIC_MENU_API_URL ||
  (extra.apiBaseUrl as string | undefined) ||
  ""
).replace(/\/$/, "");

if (!DEFAULT_API && __DEV__) {
  console.warn(
    "[tenant] EXPO_PUBLIC_MENU_API_URL is unset — set it in .env / tenants/*.env"
  );
}

/**
 * Locked tenant for this binary.
 * Default matches the Foodie's Lounge seed restaurant.
 */
export const TENANT = {
  restaurantId: positiveInt(
    extra.restaurantId ?? process.env.EXPO_PUBLIC_RESTAURANT_ID,
    1
  ),
  restaurantSlug: String(
    extra.restaurantSlug ||
      process.env.EXPO_PUBLIC_RESTAURANT_SLUG ||
      "foodies-lounge"
  ).trim(),
  /** Display fallback until /api/restaurant/{slug}/ loads */
  displayName: String(
    extra.restaurantName ||
      process.env.EXPO_PUBLIC_RESTAURANT_NAME ||
      BRAND.name
  ).trim(),
  apiBaseUrl: String(extra.apiBaseUrl || DEFAULT_API).replace(/\/$/, ""),
  androidPackage: String(
    extra.androidPackage ||
      process.env.EXPO_PUBLIC_ANDROID_PACKAGE ||
      "com.flashiptechnologies.foodieslounge"
  ).trim(),
} as const;

export function restaurantIdHeader(): Record<"X-Restaurant-Id", string> {
  return { "X-Restaurant-Id": String(TENANT.restaurantId) };
}
