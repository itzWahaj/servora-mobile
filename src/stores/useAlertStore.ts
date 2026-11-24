import { create } from "zustand";

export type AlertAction = {
  label: string;
  /** Visual style — primary is filled brand, ghost is outline/cancel. */
  variant?: "primary" | "ghost" | "danger";
  onPress?: () => void;
};

type AlertState = {
  visible: boolean;
  title: string;
  message: string;
  actions: AlertAction[];
  show: (message: string, title?: string) => void;
  confirm: (options: {
    title?: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
    onConfirm: () => void;
    onCancel?: () => void;
  }) => void;
  hide: () => void;
};

const DEFAULT_OK: AlertAction[] = [{ label: "OK", variant: "primary" }];

export const useAlertStore = create<AlertState>((set, get) => ({
  visible: false,
  title: "Notice",
  message: "",
  actions: DEFAULT_OK,
  show: (message, title = "Notice") =>
    set({
      visible: true,
      title,
      message: String(message ?? ""),
      actions: DEFAULT_OK,
    }),
  confirm: ({
    title = "Confirm",
    message,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    destructive = false,
    onConfirm,
    onCancel,
  }) =>
    set({
      visible: true,
      title,
      message: String(message ?? ""),
      actions: [
        {
          label: cancelLabel,
          variant: "ghost",
          onPress: () => {
            get().hide();
            onCancel?.();
          },
        },
        {
          label: confirmLabel,
          variant: destructive ? "danger" : "primary",
          onPress: () => {
            get().hide();
            onConfirm();
          },
        },
      ],
    }),
  hide: () => set({ visible: false, actions: DEFAULT_OK }),
}));

/** Drop-in replacement for window/native `alert()` — never pass raw objects. */
export function showAlert(message: string, title = "Notice") {
  useAlertStore.getState().show(message, title);
}

export function showConfirm(options: {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}) {
  useAlertStore.getState().confirm(options);
}

export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === "string" && e.trim()) return e;
  return fallback;
}
