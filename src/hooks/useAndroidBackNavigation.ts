import { useEffect } from "react";
import { BackHandler, Platform } from "react-native";
import { usePathname, useRouter, type Href } from "expo-router";
import { TENANT } from "@/constants/tenant";
import { showConfirm, useAlertStore } from "@/stores/useAlertStore";
import {
  isHomePath,
  useNavHistoryStore,
} from "@/stores/useNavHistoryStore";

type Options = {
  /** When the Omnitrix dial is open, back closes it first. */
  isDialOpen?: boolean;
  onCloseDial?: () => void;
};

/**
 * Professional Android back behavior for the customer app:
 * 1) Dismiss dial / alert overlays
 * 2) Pop to the previous page in our hub history
 * 3) If already on Home, confirm before exiting the app
 */
export function useAndroidBackNavigation(options: Options = {}) {
  const { isDialOpen = false, onCloseDial } = options;
  const pathname = usePathname();
  const router = useRouter();
  const record = useNavHistoryStore((s) => s.record);

  // Fresh hub history when the customer shell mounts.
  useEffect(() => {
    useNavHistoryStore.getState().reset();
    record(pathname || "/");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount only
  }, []);

  // Keep hub history in sync with the visible route.
  useEffect(() => {
    record(pathname || "/");
  }, [pathname, record]);

  useEffect(() => {
    if (Platform.OS !== "android") return;

    const onBack = () => {
      // Overlay: alert / confirm
      if (useAlertStore.getState().visible) {
        useAlertStore.getState().hide();
        return true;
      }

      // Overlay: Omnitrix dial
      if (isDialOpen) {
        onCloseDial?.();
        return true;
      }

      const previous = useNavHistoryStore.getState().popToPrevious();
      if (previous != null) {
        router.navigate(previous as Href);
        return true;
      }

      if (!isHomePath(pathname || "/")) {
        useNavHistoryStore.getState().reset();
        router.navigate("/");
        return true;
      }

      // Home root — confirm exit
      showConfirm({
        title: "Leave the app?",
        message: `Are you sure you want to close ${TENANT.displayName}?`,
        confirmLabel: "Close app",
        cancelLabel: "Stay",
        destructive: true,
        onConfirm: () => {
          BackHandler.exitApp();
        },
      });
      return true;
    };

    const sub = BackHandler.addEventListener("hardwareBackPress", onBack);
    return () => sub.remove();
  }, [isDialOpen, onCloseDial, pathname, router]);
}
