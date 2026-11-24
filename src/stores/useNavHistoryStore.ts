import { create } from "zustand";

function normalizePath(path: string): string {
  if (!path || path === "") return "/";
  return path;
}

type NavHistoryState = {
  stack: string[];
  /** Record a visited route. Visiting home resets the stack (home is the hub). */
  record: (path: string) => void;
  /** Previous route in the stack, or null if only home / empty. */
  previous: () => string | null;
  /** Drop the current route; returns the route to navigate to, or null. */
  popToPrevious: () => string | null;
  reset: () => void;
};

export const useNavHistoryStore = create<NavHistoryState>((set, get) => ({
  stack: ["/"],

  record: (path) => {
    const next = normalizePath(path);
    const { stack } = get();
    const last = stack[stack.length - 1];
    if (last === next) return;

    // Home is the hub — clear side trips when returning there.
    if (next === "/") {
      set({ stack: ["/"] });
      return;
    }

    set({ stack: [...stack.slice(-18), next] });
  },

  previous: () => {
    const { stack } = get();
    if (stack.length < 2) return null;
    return stack[stack.length - 2] ?? null;
  },

  popToPrevious: () => {
    const { stack } = get();
    if (stack.length < 2) return null;
    const nextStack = stack.slice(0, -1);
    const target = nextStack[nextStack.length - 1] ?? "/";
    set({ stack: nextStack.length ? nextStack : ["/"] });
    return target;
  },

  reset: () => set({ stack: ["/"] }),
}));

export function isHomePath(path: string): boolean {
  const p = normalizePath(path);
  return p === "/";
}
