/**
 * Best-effort push registration.
 * Registers the Expo push token with the backend when an endpoint exists.
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import { registerDevicePushToken } from "./api";

type NotificationsModule = typeof import("expo-notifications");

let Notifications: NotificationsModule | null = null;
try {
  // Optional until a native rebuild includes the module
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Notifications = require("expo-notifications");
} catch {
  Notifications = null;
}

export function pushNotificationsAvailable(): boolean {
  return Notifications != null && Platform.OS !== "web";
}

export async function registerForPushNotifications(): Promise<string | null> {
  if (!Notifications || Platform.OS === "web") return null;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  const settings = await Notifications.getPermissionsAsync();
  let status = settings.status;
  if (status !== "granted") {
    const asked = await Notifications.requestPermissionsAsync();
    status = asked.status;
  }
  if (status !== "granted") return null;

  const projectId =
    Constants.easConfig?.projectId ||
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
      ?.eas?.projectId;
  const token = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined
  );
  const value = token.data;
  if (!value) return null;

  try {
    await registerDevicePushToken({
      token: value,
      platform: Platform.OS,
      provider: "expo",
    });
  } catch {
    // Keep local permission even if server has no device endpoint yet
  }
  return value;
}
