import { create } from "zustand";

type AlertState = {
  visible: boolean;
  title: string;
  message: string;
  show: (message: string, title?: string) => void;
  hide: () => void;
};

export const useAlertStore = create<AlertState>((set) => ({
  visible: false,
  title: "Notice",
  message: "",
  show: (message, title = "Notice") =>
    set({
      visible: true,
      title,
      message: String(message ?? ""),
    }),
  hide: () => set({ visible: false }),
}));

/** Drop-in replacement for window/native `alert()` — never pass raw objects. */
export function showAlert(message: string, title = "Notice") {
  useAlertStore.getState().show(message, title);
}

export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === "string" && e.trim()) return e;
  return fallback;
}
